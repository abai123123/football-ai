"""Local AI (Ollama): match, player and episode analysis + questions about a match.

Reliability for a live demo:
1. Answers are saved in ai_reports; a saved answer is returned instantly.
2. If Ollama is off or silent for FIRST_TOKEN_TIMEOUT seconds, the server
   returns a rule-based analysis built from the same numbers (no AI needed).
3. The model is loaded into memory when the server starts (warm-up).
"""
import hashlib
import json
import os
import threading
import urllib.request

import analysis
import insights
from db import execute, query_one
from i18n_ru import team_ru

MODEL = os.getenv("OLLAMA_MODEL", "qwen2.5:3b")
OLLAMA = os.getenv("OLLAMA_HOST", "http://localhost:11434")
FIRST_TOKEN_TIMEOUT = int(os.getenv("AI_TIMEOUT", "30"))

SYSTEM = ("Ты — футбольный тактический аналитик. Пиши по-русски, живо и по делу, "
          "опираясь только на переданные цифры. Не выдумывай факты, которых нет в данных. "
          "Используй короткие абзацы и маркированные списки, заголовки разделов выделяй **жирным**.")

POS = {1: "вратарь", 2: "правый защитник", 3: "правый центральный защитник", 4: "центральный защитник",
       5: "левый центральный защитник", 6: "левый защитник", 7: "правый латераль", 8: "левый латераль",
       9: "правый опорник", 10: "опорный полузащитник", 11: "левый опорник", 12: "правый полузащитник",
       13: "правый центральный полузащитник", 14: "центральный полузащитник",
       15: "левый центральный полузащитник", 16: "левый полузащитник", 17: "правый вингер",
       18: "правый атакующий полузащитник", 19: "атакующий полузащитник",
       20: "левый атакующий полузащитник", 21: "левый вингер", 22: "правый нападающий",
       23: "центральный нападающий", 24: "левый нападающий", 25: "второй нападающий"}


def status():
    try:
        with urllib.request.urlopen(OLLAMA + "/api/tags", timeout=2) as r:
            names = [m["name"] for m in json.loads(r.read()).get("models", [])]
        return {"online": True, "model": MODEL, "installed": MODEL in names, "models": names}
    except Exception:
        return {"online": False, "model": MODEL, "installed": False, "models": []}


def warmup():
    """Load the model into memory in the background so the first answer is fast."""
    def run():
        try:
            body = json.dumps({"model": MODEL, "keep_alive": "60m"}).encode()
            urllib.request.urlopen(urllib.request.Request(OLLAMA + "/api/generate", data=body,
                                                          headers={"Content-Type": "application/json"}), timeout=120).read()
        except Exception:
            pass
    threading.Thread(target=run, daemon=True).start()


def cached(kind, key):
    row = query_one("""SELECT content FROM ai_reports
                       WHERE subject_type = %s AND subject_key = %s AND model = %s""",
                    (kind, str(key), MODEL))
    return row["content"] if row else None


def save(kind, key, text):
    execute("""INSERT INTO ai_reports (subject_type, subject_key, model, content)
               VALUES (%s, %s, %s, %s)
               ON CONFLICT (subject_type, subject_key, model)
               DO UPDATE SET content = EXCLUDED.content, created_at = now()""",
            (kind, str(key), MODEL, text))


def stream(kind, key, prompt, refresh=False, fallback=None):
    """Yield text chunks: saved answer -> live Ollama -> rule-based fallback."""
    if not refresh:
        old = cached(kind, key)
        if old:
            yield old
            return
    body = json.dumps({"model": MODEL, "system": SYSTEM, "prompt": prompt, "stream": True, "keep_alive": "60m",
                       "options": {"temperature": 0.4, "num_ctx": 4096}}).encode()
    req = urllib.request.Request(OLLAMA + "/api/generate", data=body,
                                 headers={"Content-Type": "application/json"})
    parts = []
    try:
        # timeout = max wait for the next piece of data (also the first token)
        with urllib.request.urlopen(req, timeout=FIRST_TOKEN_TIMEOUT) as r:
            for line in r:
                if not line.strip():
                    continue
                msg = json.loads(line)
                chunk = msg.get("response", "")
                if chunk:
                    parts.append(chunk)
                    yield chunk
                if msg.get("done"):
                    break
    except Exception:
        if parts:
            yield "\n\n_(модель прервалась — ответ неполный)_"
            return
        if fallback:
            yield ("⚡ _Локальная модель недоступна или не ответила за " f"{FIRST_TOKEN_TIMEOUT} с — показан "
                   "автоматический разбор по данным из базы._\n\n")
            yield fallback()
        else:
            yield "⚠️ Локальная модель недоступна. Запустите приложение Ollama."
        return
    text = "".join(parts).strip()
    if text:
        save(kind, key, text)


# ---------------------------------------------------------------- prompts
def match_prompt(mid):
    d = analysis.match_full(mid)
    m, st = d["match"], d["stats"]
    eps = analysis.episodes(mid)
    prob = insights.probabilities(mid)
    sc = insights.match_scenarios(mid)

    def team(side):
        s = st.get(side, {})
        f = d["formations"][side]
        shape = f[0]["formation"] if f else "?"
        shifts = ", ".join(f"{x['minute']}' → {x['formation']}" for x in f[1:]) or "нет"
        top = sorted(d["lineups"][side], key=lambda p: -p["rating"])[:3]
        ch = ", ".join(f"{insights.CH[k]} xG {v['xg']}" for k, v in sc[side]["channels"].items())
        return (f"{m[side]}: схема {shape}, изменения: {shifts}; владение {s.get('possession')}%, "
                f"удары {s.get('shots')} (в створ {s.get('on_target')}), xG {s.get('xg')}, "
                f"пасы {s.get('passes')} (точность {s.get('pass_accuracy')}%), прессинг {s.get('pressures')}, "
                f"отборы {s.get('tackles')}, перехваты {s.get('interceptions')}, потери {s.get('losses')}. "
                f"Каналы атак: {ch}. "
                f"Лучшие: " + ", ".join(f"{p['nickname'] or p['name']} ({p['rating']})" for p in top))
    ep = "\n".join(f"- {e['minute']}' {e['kind']}: {e['player']} ({m[e['side']]}), xG {e['xg']}"
                   + (f", перед этим ошибка {e['error']['player']}" if e.get('error') else "")
                   for e in eps[:14])
    return f"""Матч {m['competition']} {m['season_name']}, стадия «{m['stage']}»:
{m['home']} {m['home_score']}:{m['away_score']} {m['away']} ({m['match_date']}).
Вероятности исхода по качеству моментов: {m['home']} {prob['post']['home']}%, ничья {prob['post']['draw']}%, {m['away']} {prob['post']['away']}%.

{team('home')}
{team('away')}

Ключевые эпизоды:
{ep}

Сделай тактический разбор матча:
**Итог** — 2-3 предложения, заслуженный ли результат (сравни голы и xG).
**Тактика {m['home']}** и **Тактика {m['away']}** — схема, стиль (владение, прессинг), откуда шли атаки.
**Переломные моменты** — 3-4 эпизода.
**Главные ошибки** — кто и что сделал не так.
**Что нужно было изменить** — по 2 совета каждому тренеру."""


def player_prompt(pid):
    d = analysis.player(pid)
    p = d["player"]
    radar = ", ".join(f"{r['label']}: {r['per90']} за 90 мин (лучше {r['pct']}% игроков позиции)"
                      for r in d["radar"])
    games = "\n".join(f"- {g['home']} {g['home_score']}:{g['away_score']} {g['away']} ({g['stage']}): "
                      f"{g['minutes_played']} мин, голы {g['goals']}, xG {g['xg']}, ключевые пасы {g['key_passes']}, "
                      f"оценка {g['rating']}" for g in d["games"])
    return f"""Игрок: {p['nickname'] or p['name']} ({p['name']}), сборная {p['team']},
амплуа: {POS.get(p['position_id'], 'игрок')}. Турнир: {p['apps']} матчей, {p['minutes']} минут.
Итого: голы {p['goals']}, xG {p['xg']}, удары {p['shots']}, голевые пасы {p['assists']},
ключевые пасы {p['key_passes']}, точные пасы {p['passes_completed']} из {p['passes']},
обводки {p['dribbles']}, отборы {p['tackles']}, перехваты {p['interceptions']},
прессинг {p['pressures']}, потери {p['ball_losses']}, сейвы {p['saves']}.
Профиль за 90 минут: {radar}.
Матчи:
{games}

Напиши скаутский отчёт:
**Роль и стиль** — как играет.
**Сильные стороны** — 3 пункта с цифрами.
**Слабые стороны** — 2-3 пункта с цифрами.
**Лучший матч** турнира и почему.
**Реализация** — сравни голы и xG.
**Совет тренеру** — как лучше использовать игрока."""


def episode_prompt(event_id):
    d = analysis.episode(event_id)
    s = d["shot"]
    lines = "\n".join(f"- {a['name']} ({'атака' if a['team'] == 'att' else 'оборона'}, "
                      f"{ {'good': 'верно', 'warn': 'можно лучше', 'bad': 'ошибка'}[a['status']] }): {a['text']}"
                      for a in d["advice"])
    chain = " → ".join(f"{c['player']} ({c['type']})" for c in d["chain"][-8:])
    return f"""Эпизод матча {d['match']['home']} — {d['match']['away']}, {s['minute']}-я минута.
Атакует {d['attack_team']}, обороняется {d['defend_team']}.
Удар: {s['player']}, результат {s['outcome']}, xG {s['xg']}.
Развитие атаки: {chain}.
Факты: {json.dumps(d['facts'], ensure_ascii=False)}.
Разбор по игрокам (правила):
{lines}

Опиши эпизод как тренер на видеоразборе:
**Как развивалась атака** — 2-3 предложения.
**Ошибки обороны** — кто конкретно и что сделал не так.
**Что нужно было сделать** — по одному конкретному действию для каждого ключевого игрока обеих команд.
**Вывод** — одно предложение."""


# ---------------------------------------------------------------- questions about a match
def question_key(mid, q):
    norm = " ".join(q.lower().split())
    return f"{mid}:{hashlib.sha1(norm.encode()).hexdigest()[:16]}"


def ask_prompt(mid, question):
    d = analysis.match_full(mid)
    m = d["match"]
    rows = []
    for side in ("home", "away"):
        for p in d["lineups"][side]:
            rows.append(f"{p['nickname'] or p['name']} | {m[side]} | {POS.get(p['position_id'], '')} | {p['minutes_played']} мин | "
                        f"голы {p['goals']} | xG {p['xg']} | удары {p['shots']} | ключ.пасы {p['key_passes']} | "
                        f"голевые {p['assists']} | пасы {p['passes_completed']}/{p['passes']} | "
                        f"отборы {p['tackles']} | перехваты {p['interceptions']} | потери {p['ball_losses']} | "
                        f"оценка {p['rating']}")
    eps = "\n".join(f"- {e['minute']}' {e['kind']}: {e['player']} ({m[e['side']]}), xG {e['xg']}"
                    + (f", до этого ошибка {e['error']['player']} ({e['error']['type']})" if e.get("error") else "")
                    for e in analysis.episodes(mid))
    st = d["stats"]
    team = lambda s: ", ".join(f"{k} {v}" for k, v in st.get(s, {}).items() if k != "team_id")
    return f"""Данные матча {m['home']} {m['home_score']}:{m['away_score']} {m['away']} ({m['stage']}).
Команды: {m['home']}: {team('home')}.
{m['away']}: {team('away')}.
Игроки (имя | команда | позиция | минуты | цифры):
{chr(10).join(rows)}
Эпизоды:
{eps}

Словарь: «ошибки», «потери» = столбец «потери» (потери мяча, плохой приём) и эпизоды «ошибка»;
«защитники» = позиции со словом «защитник» или «латераль»; «моменты», «шансы» = xG и ключевые пасы;
«лучший» = оценка. Сравнивай игроков по числам из таблицы и называй конкретные числа.

Вопрос пользователя: {question}
Ответь коротко (до 8 предложений или список), только по этим данным, с конкретными именами и цифрами.
Если в данных нет ответа — так и скажи."""


def ask_fallback(mid):
    return lambda: ("Свободные вопросы требуют AI. Пока модель недоступна, выберите готовый вопрос выше — "
                    "на них ответ считается прямо из базы и работает без AI.")


# ---------------------------------------------------------------- rule-based fallbacks (no AI)
def match_fallback(mid):
    d = analysis.match_full(mid)
    m, st = d["match"], d["stats"]
    p = insights.probabilities(mid)
    h, a = team_ru(m["home"]), team_ru(m["away"])
    out = ["**Итог**",
           f"Счёт {m['home_score']}:{m['away_score']}, xG {m['home_xg']:.2f} — {m['away_xg']:.2f}. "
           f"По качеству моментов шансы были: {h} {p['post']['home']}%, ничья {p['post']['draw']}%, {a} {p['post']['away']}%."]
    for side, name in (("home", h), ("away", a)):
        s = st.get(side, {})
        f = d["formations"][side]
        out += [f"**Тактика: {name}**",
                f"- Схема {f[0]['formation'] if f else '—'}, владение {s.get('possession')}%, точность пасов {s.get('pass_accuracy')}%.",
                f"- Удары {s.get('shots')} (в створ {s.get('on_target')}), прессинг {s.get('pressures')}, отборы+перехваты {s.get('tackles', 0) + s.get('interceptions', 0)}."]
    out.append(insights.quick_answer(mid, "scenarios").split("\n\n", 1)[1])
    goals = [e for e in analysis.episodes(mid) if e["kind"] in ("goal", "own_goal")]
    out.append("**Переломные моменты**")
    out += [f"- {e['minute']}' — гол {e['player']} ({team_ru(m[e['side']])})" + (f", после ошибки {e['error']['player']}" if e.get("error") else "") for e in goals] or ["- Голов не было."]
    out.append("**Главные ошибки**")
    out.append(insights.quick_answer(mid, "losses").split("\n\n", 1)[1])
    out.append("**Лучшие игроки**")
    out.append(insights.quick_answer(mid, "best").split("\n\n", 1)[1])
    return "\n".join(out)


def player_fallback(pid):
    d = analysis.player(pid)
    p = d["player"]
    rad = sorted(d["radar"], key=lambda r: -r["pct"])
    best = max(d["games"], key=lambda g: g["rating"]) if d["games"] else None
    diff = p["goals"] - p["xg"]
    out = ["**Роль и стиль**",
           f"{p['nickname'] or p['name']} — {POS.get(p['position_id'], 'игрок')}, {team_ru(p['team'])}: {p['apps']} матчей, {p['minutes']} минут.",
           "**Сильные стороны**"]
    out += [f"- {r['label']}: {r['per90']} за 90 мин — лучше {r['pct']}% игроков позиции" for r in rad[:3]]
    out.append("**Слабые стороны**")
    out += [f"- {r['label']}: {r['per90']} за 90 мин — лучше только {r['pct']}%" for r in rad[-2:]]
    if best:
        out += ["**Лучший матч**", f"{team_ru(best['home'])} {best['home_score']}:{best['away_score']} {team_ru(best['away'])} — оценка {best['rating']}, голы {best['goals']}, xG {best['xg']:.2f}."]
    out += ["**Реализация**",
            f"Голов {p['goals']:.0f} при xG {p['xg']:.2f}: " + ("забивает больше ожидаемого — отличная реализация." if diff > 0.5
                                                               else "реализует ниже ожидаемого — моменты есть, точности не хватает." if diff < -0.5
                                                               else "забивает примерно столько, сколько ожидалось.")]
    return "\n".join(out)


def episode_fallback(eid):
    d = analysis.episode(eid)
    s = d["shot"]
    chain = " → ".join(dict.fromkeys(c["player"] for c in d["chain"] if c["player"]))
    bad_def = [a for a in d["advice"] if a["team"] == "def" and a["status"] != "good"]
    todo = [a for a in d["advice"] if a["status"] != "good"]
    out = ["**Как развивалась атака**",
           f"{team_ru(d['attack_team'])}: {chain}. Удар {s['player']} — xG {s['xg']:.2f}, итог: {s['outcome']}.",
           "**Ошибки обороны**"]
    out += [f"- {a['name']}: {a['text']}" for a in bad_def] or ["- Явных ошибок в расстановке нет."]
    out.append("**Что нужно было сделать**")
    out += [f"- {a['name']} ({'атака' if a['team'] == 'att' else 'оборона'}): {a['text']}" for a in todo] or ["- Все действовали верно."]
    out += ["**Вывод**", "Решающими стали ошибки, отмеченные красным в 3D-сцене." if bad_def else "Эпизод решило качество атаки."]
    return "\n".join(out)
