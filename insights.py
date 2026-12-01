"""Deeper analytics: risk and pressing zones, attack scenarios, expected vs real
(xG), win probabilities and fixed "quick answers" about a match.
"""
import math

import analysis
from analysis import cached, r2
from db import query
from i18n_ru import team_ru

LOSS_TYPES = ("Dispossessed", "Miscontrol", "Error")


def _grid(w, h):
    return [[0] * w for _ in range(h)]


def _cell(x, y, size):
    return min(int(x // size), int(120 // size) - 1), min(int(y // size), int(80 // size) - 1)


# ---------------------------------------------------------------- zones
def zones(mid):
    """Pressing density (5-yard cells) and risk zones (10-yard cells) per team, in the match frame."""
    def load():
        m = analysis.match(mid)
        press = {"home": _grid(24, 16), "away": _grid(24, 16)}
        risk = {"home": _grid(12, 8), "away": _grid(12, 8)}
        risk_xg = {"home": _grid(12, 8), "away": _grid(12, 8)}
        side = lambda tid: "home" if tid == m["home_id"] else "away"

        def to_match(s, x, y):
            return (x, y) if s == "home" else (120 - x, 80 - y)

        for r in query("""SELECT team_id, x, y FROM events
                          WHERE match_id = %s AND type = 'Pressure' AND x IS NOT NULL AND period < 5""", (mid,)):
            s = side(r["team_id"])
            bx, by = _cell(*to_match(s, r["x"], r["y"]), 5)
            press[s][by][bx] += 1

        losses = query(f"""
            SELECT period, ts, team_id, x, y FROM events
            WHERE match_id = %s AND period < 5 AND x IS NOT NULL
              AND (type IN %s OR (type = 'Pass' AND outcome IN ('Incomplete', 'Out')))
            ORDER BY period, ts""", (mid, LOSS_TYPES))
        shots = query("""SELECT period, ts, team_id, xg FROM events
                         WHERE match_id = %s AND type = 'Shot' AND period < 5""", (mid,))
        for s_ in shots:
            # the last ball loss by the other team within 20 s before the shot
            cand = [l for l in losses if l["period"] == s_["period"] and l["team_id"] != s_["team_id"]
                    and 0 <= s_["ts"] - l["ts"] <= 20]
            if not cand:
                continue
            l = cand[-1]
            s = side(l["team_id"])
            bx, by = _cell(*to_match(s, l["x"], l["y"]), 10)
            risk[s][by][bx] += 1
            risk_xg[s][by][bx] = round(risk_xg[s][by][bx] + float(s_["xg"] or 0), 2)
        return {"pressure": press, "risk": risk, "risk_xg": risk_xg}
    return cached(("zones", mid), 3600, load)


# ---------------------------------------------------------------- attack scenarios
def _channel(y):
    return "left" if y < 80 / 3 else "right" if y > 160 / 3 else "center"


def shot_scenarios(mid):
    """Classify every shot: how the attack started (type) and which channel it came through."""
    def load():
        m = analysis.match(mid)
        evs = query("""
            SELECT idx, period, ts, team_id, possession, possession_team_id, play_pattern, type, subtype,
                   x, y, xg, outcome
            FROM events WHERE match_id = %s AND period < 5 AND x IS NOT NULL
            ORDER BY idx""", (mid,))
        first = {}       # (possession, team) -> first own event
        entry = {}       # (possession, team) -> first own event in the final third
        for e in evs:
            k = (e["possession"], e["team_id"])
            if e["team_id"] != e["possession_team_id"]:
                continue
            first.setdefault(k, e)
            if e["x"] >= 80 and k not in entry:
                entry[k] = e
        out = []
        for e in evs:
            if e["type"] != "Shot":
                continue
            k = (e["possession"], e["team_id"])
            pat = e["play_pattern"] or ""
            if e["subtype"] == "Penalty":
                kind = "penalty"
            elif e["subtype"] in ("Free Kick", "Corner") or pat in ("From Corner", "From Free Kick", "From Throw In"):
                kind = "set_piece"
            elif pat == "From Counter" or (k in first and first[k]["x"] < 60 and e["ts"] - first[k]["ts"] <= 15):
                kind = "counter"
            else:
                kind = "positional"
            ent = entry.get(k) or e
            out.append({"side": "home" if e["team_id"] == m["home_id"] else "away", "team_id": e["team_id"],
                        "kind": kind, "channel": _channel(ent["y"]), "xg": float(e["xg"] or 0),
                        "goal": e["outcome"] == "Goal"})
        return out
    return cached(("scen", mid), 3600, load)


def summarize_scenarios(shots):
    res = {"channels": {}, "kinds": {}, "shots": len(shots), "xg": round(sum(s["xg"] for s in shots), 2)}
    for key, field in (("channels", "channel"), ("kinds", "kind")):
        for s in shots:
            d = res[key].setdefault(s[field], {"shots": 0, "xg": 0.0, "goals": 0})
            d["shots"] += 1
            d["xg"] = round(d["xg"] + s["xg"], 2)
            d["goals"] += s["goal"]
    return res


def match_scenarios(mid):
    shots = shot_scenarios(mid)
    return {side: summarize_scenarios([s for s in shots if s["side"] == side]) for side in ("home", "away")}


# ---------------------------------------------------------------- probabilities
def _dist_from_shots(xgs):
    """Exact distribution of goals when every shot is a separate chance (convolution)."""
    d = [1.0]
    for p in xgs:
        p = min(max(p, 0), 0.99)
        n = [0.0] * (len(d) + 1)
        for k, v in enumerate(d):
            n[k] += v * (1 - p)
            n[k + 1] += v * p
        d = n
    return d


def _poisson(lam, n=11):
    return [math.exp(-lam) * lam ** k / math.factorial(k) for k in range(n)]


def _outcome(dh, da):
    w = dr = l = 0.0
    for i, a in enumerate(dh):
        for j, b in enumerate(da):
            if i > j:
                w += a * b
            elif i == j:
                dr += a * b
            else:
                l += a * b
    t = w + dr + l or 1
    return {"home": round(100 * w / t), "draw": round(100 * dr / t), "away": round(100 * l / t)}


def probabilities(mid):
    """Post-match 'deserved result' from the shots, and a pre-match forecast from earlier matches."""
    def load():
        m = analysis.match(mid)
        shots = query("""SELECT team_id, xg FROM events
                         WHERE match_id = %s AND type = 'Shot' AND period < 5""", (mid,))
        dh = _dist_from_shots([float(s["xg"] or 0) for s in shots if s["team_id"] == m["home_id"]])
        da = _dist_from_shots([float(s["xg"] or 0) for s in shots if s["team_id"] == m["away_id"]])
        post = _outcome(dh, da)

        def form(tid):
            rows = query("""
                SELECT m.match_id,
                       SUM(e.xg) FILTER (WHERE e.team_id = %s) AS xg_for,
                       SUM(e.xg) FILTER (WHERE e.team_id <> %s) AS xg_against
                FROM matches m JOIN events e ON e.match_id = m.match_id AND e.type = 'Shot' AND e.period < 5
                WHERE m.competition_id = %s AND m.season_id = %s
                  AND (m.home_team_id = %s OR m.away_team_id = %s)
                  AND (m.match_date, m.kick_off) < (%s::date, %s::time)
                GROUP BY m.match_id""",
                (tid, tid, m["competition_id"], m["season_id"], tid, tid, m["match_date"], m["kick_off"] or "00:00"))
            if not rows:
                return None
            return (sum(float(r["xg_for"] or 0) for r in rows) / len(rows),
                    sum(float(r["xg_against"] or 0) for r in rows) / len(rows), len(rows))
        fh, fa = form(m["home_id"]), form(m["away_id"])
        base = 1.25
        lam_h = ((fh[0] if fh else base) + (fa[1] if fa else base)) / 2
        lam_a = ((fa[0] if fa else base) + (fh[1] if fh else base)) / 2
        pre = _outcome(_poisson(lam_h), _poisson(lam_a))
        actual = "home" if m["home_score"] > m["away_score"] else "away" if m["away_score"] > m["home_score"] else "draw"
        return {"post": post, "pre": pre, "expected_goals": {"home": round(lam_h, 2), "away": round(lam_a, 2)},
                "history": {"home": fh[2] if fh else 0, "away": fa[2] if fa else 0}, "actual": actual}
    return cached(("prob", mid), 3600, load)


# ---------------------------------------------------------------- tournament: expected vs real
def tournament(comp, season):
    def load():
        teams = query("""
            SELECT DISTINCT t.team_id, t.name, t.color_primary
            FROM teams t JOIN matches m ON t.team_id IN (m.home_team_id, m.away_team_id)
            WHERE m.competition_id = %s AND m.season_id = %s""", (comp, season))
        ms = analysis.matches(comp, season)
        stats = {t["team_id"]: {"team_id": t["team_id"], "name": t["name"], "color": t["color_primary"],
                                "matches": 0, "goals": 0, "conceded": 0, "xg": 0.0, "xga": 0.0,
                                "points": 0, "xpoints": 0.0,
                                "scenarios": []} for t in teams}
        for m in ms:
            p = probabilities(m["match_id"])["post"]
            for side, other in (("home", "away"), ("away", "home")):
                s = stats[m[f"{side}_id"]]
                s["matches"] += 1
                s["goals"] += m[f"{side}_score"]
                s["conceded"] += m[f"{other}_score"]
                s["xg"] += m[f"{side}_xg"]
                s["xga"] += m[f"{other}_xg"]
                gs, go = m[f"{side}_score"], m[f"{other}_score"]
                s["points"] += 3 if gs > go else 1 if gs == go else 0
                s["xpoints"] += (3 * p[side] + p["draw"]) / 100
            for sh in shot_scenarios(m["match_id"]):
                stats[sh["team_id"]]["scenarios"].append(sh)
        out = []
        for s in stats.values():
            sc = summarize_scenarios(s.pop("scenarios"))
            s.update(xg=round(s["xg"], 2), xga=round(s["xga"], 2), xpoints=round(s["xpoints"], 1),
                     finishing=round(s["goals"] - s["xg"], 2), scenarios=sc)
            out.append(s)
        out.sort(key=lambda s: -s["xg"])
        ps = [p for p in analysis.players(comp, season) if p["shots"] >= 5]
        for p in ps:
            p["diff"] = round(p["goals"] - p["xg"], 2)
        keep = ("player_id", "name", "nickname", "team", "color_primary", "goals", "xg", "shots", "diff", "jersey")
        slim = lambda rows: [{k: r[k] for k in keep} for r in rows]
        return {
            "teams": out,
            "clinical": slim(sorted(ps, key=lambda p: -p["diff"])[:8]),
            "wasteful": slim(sorted(ps, key=lambda p: p["diff"])[:8]),
        }
    return cached(("tournament", comp, season), 3600, load)


# ---------------------------------------------------------------- search index
def search_index(comp, season):
    def load():
        goals = query("""
            SELECT e.event_id::text AS id, e.match_id, e.minute, COALESCE(p.nickname, p.name) AS player,
                   h.name AS home, a.name AS away
            FROM events e JOIN matches m USING (match_id)
            JOIN players p USING (player_id)
            JOIN teams h ON h.team_id = m.home_team_id JOIN teams a ON a.team_id = m.away_team_id
            WHERE m.competition_id = %s AND m.season_id = %s AND e.type = 'Shot'
              AND e.outcome = 'Goal' AND e.period < 5
            ORDER BY m.match_date, e.idx""", (comp, season))
        ms = [{k: m[k] for k in ("match_id", "home", "away", "home_score", "away_score", "stage", "match_date")}
              for m in analysis.matches(comp, season)]
        ps = [{k: p[k] for k in ("player_id", "name", "nickname", "team", "goals", "position_id")}
              for p in analysis.players(comp, season)]
        return {"matches": ms, "players": ps, "goals": goals}
    return cached(("search", comp, season), 3600, load)


# ---------------------------------------------------------------- quick answers (no AI needed)
QUICK = {
    "best": "Кто лучший игрок матча?",
    "creators": "Кто создал больше всего моментов?",
    "losses": "Где случились главные потери?",
    "shooters": "У кого были лучшие шансы забить?",
    "pressing": "Кто больше всех прессинговал?",
    "deserved": "Заслуженный ли результат?",
    "scenarios": "Откуда шли опасные атаки?",
}
CH = {"left": "левый фланг", "center": "центр", "right": "правый фланг"}
KINDS = {"positional": "позиционные атаки", "counter": "контратаки", "set_piece": "стандарты", "penalty": "пенальти"}


def quick_answer(mid, key):
    d = analysis.match_full(mid)
    if not d or key not in QUICK:
        return None
    m = d["match"]
    players = [dict(p, side=s) for s in ("home", "away") for p in d["lineups"][s]]
    stats = {p["player_id"]: p for p in query(
        "SELECT player_id, pressures, recoveries FROM player_match_stats WHERE match_id = %s", (mid,))}
    name = lambda p: f"**{p['nickname'] or p['name']}** ({team_ru(m[p['side']])})"
    lines = []
    if key == "best":
        for p in sorted(players, key=lambda p: -p["rating"])[:5]:
            lines.append(f"- {name(p)} — оценка {p['rating']}: голы {p['goals']}, xG {p['xg']:.2f}, "
                         f"ключевые пасы {p['key_passes']}, отборы+перехваты {p['tackles'] + p['interceptions']}")
    elif key == "creators":
        for p in sorted(players, key=lambda p: (-p["key_passes"], -p["assists"]))[:5]:
            lines.append(f"- {name(p)} — ключевых передач: {p['key_passes']}, голевых: {p['assists']}")
    elif key == "shooters":
        for p in sorted(players, key=lambda p: -float(p["xg"]))[:5]:
            lines.append(f"- {name(p)} — xG {p['xg']:.2f} из {p['shots']} ударов, голов: {p['goals']}")
    elif key == "pressing":
        for p in sorted(players, key=lambda p: -stats.get(p["player_id"], {}).get("pressures", 0))[:5]:
            s = stats.get(p["player_id"], {})
            lines.append(f"- {name(p)} — прессинг {s.get('pressures', 0)}, подборы {s.get('recoveries', 0)}")
    elif key == "losses":
        eps = [e for e in analysis.episodes(mid) if e.get("error")]
        if eps:
            lines.append("Потери, после которых соперник сразу ударил:")
            for e in eps[:6]:
                lines.append(f"- {e['minute']}' — **{e['error']['player']}**: {ERR.get(e['error']['type'], 'потеря')}, "
                             f"затем удар {e['player']} (xG {e['xg']:.2f}{', ГОЛ' if e['outcome'] == 'Goal' else ''})")
        top = sorted(players, key=lambda p: -p["ball_losses"])[:3]
        lines.append("Больше всего потерь за матч: " + ", ".join(f"{p['nickname'] or p['name']} ({p['ball_losses']})" for p in top))
        z = zones(mid)["risk"]
        for side in ("home", "away"):
            cells = [(n, bx, by) for by, row in enumerate(z[side]) for bx, n in enumerate(row) if n]
            if cells:
                n, bx, by = max(cells)
                lines.append(f"- Опасная зона {team_ru(m[side])}: {zone_name(side, bx, by)} (потерь перед ударами соперника: {n}).")
    elif key == "deserved":
        p = probabilities(mid)
        res = {"home": f"победа: {team_ru(m['home'])}", "away": f"победа: {team_ru(m['away'])}", "draw": "ничья"}
        lines.append(f"Счёт **{m['home_score']}:{m['away_score']}**, xG **{m['home_xg']:.2f} — {m['away_xg']:.2f}**.")
        lines.append(f"- По качеству моментов: {team_ru(m['home'])} {p['post']['home']}% · ничья {p['post']['draw']}% · "
                     f"{team_ru(m['away'])} {p['post']['away']}%.")
        lines.append(f"- Прогноз до матча (по прошлым играм): {p['pre']['home']}% · {p['pre']['draw']}% · {p['pre']['away']}%.")
        best = max(p["post"], key=p["post"].get)
        lines.append("- Итог: результат **заслуженный**." if best == p["actual"]
                     else f"- Итог: по моментам вероятнее был другой исход ({res[best]}) — результат **не совсем заслуженный**.")
    elif key == "scenarios":
        sc = match_scenarios(mid)
        for side in ("home", "away"):
            s = sc[side]
            if not s["shots"]:
                continue
            ch = max(s["channels"].items(), key=lambda kv: kv[1]["xg"])
            kd = max(s["kinds"].items(), key=lambda kv: kv[1]["xg"])
            lines.append(f"- **{team_ru(m[side])}**: {s['shots']} ударов, xG {s['xg']}. Опаснее всего — {CH[ch[0]]} "
                         f"(xG {ch[1]['xg']}), чаще всего через {KINDS[kd[0]]} (xG {kd[1]['xg']}).")
    return f"**{QUICK[key]}**\n\n" + "\n".join(lines)


ERR = {"Dispossessed": "потеря мяча", "Miscontrol": "плохой приём", "Error": "грубая ошибка", "Pass": "неточный пас"}


def zone_name(side, bx, by):
    # bx/by are 10-yard cells in the match frame; describe from that team's own view
    x = bx * 10 + 5 if side == "home" else 120 - (bx * 10 + 5)
    y = by * 10 + 5 if side == "home" else 80 - (by * 10 + 5)
    third = "своя треть" if x < 40 else "центр поля" if x < 80 else "чужая треть"
    flank = "левый фланг" if y < 80 / 3 else "правый фланг" if y > 160 / 3 else "середина"
    return f"{third}, {flank}"
