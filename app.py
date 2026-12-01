"""PitchLab — Flask backend.

Frontend (static/, templates/) <-> JSON API (this file) <-> PostgreSQL (db.py)
                                                     <-> Ollama local AI (ai.py)
"""
import datetime
import decimal
import os
import uuid

import psycopg2
from flask import Flask, Response, abort, jsonify, render_template, request, stream_with_context
from flask.json.provider import DefaultJSONProvider

import ai
import analysis
import insights
from db import execute, query, query_one


class JSON(DefaultJSONProvider):
    ensure_ascii = False

    def default(self, o):
        if isinstance(o, (datetime.date, datetime.datetime, datetime.time)):
            return o.isoformat()
        if isinstance(o, decimal.Decimal):
            return float(o)
        if isinstance(o, uuid.UUID):
            return str(o)
        return super().default(o)


app = Flask(__name__)
app.json = JSON(app)
PORT = int(os.getenv("PORT", "5001"))


# ---------------------------------------------------------------- errors
class BadRequest(Exception):
    pass


@app.errorhandler(psycopg2.OperationalError)
def db_unavailable(e):
    return jsonify({"error": "База данных недоступна. Запустите Postgres.app.",
                    "detail": str(e).strip()}), 503


@app.errorhandler(BadRequest)
def bad_request(e):
    return jsonify({"error": str(e)}), 400


@app.errorhandler(404)
def not_found(e):
    if request.path.startswith("/api/"):
        return jsonify({"error": "Не найдено"}), 404
    return e


def comp_args():
    """Competition from ?competition=43&season=106, default = newest loaded one."""
    c = request.args.get("competition", type=int)
    s = request.args.get("season", type=int)
    if c and s:
        return c, s
    comps = analysis.competitions()
    if not comps:
        abort(404)
    return comps[0]["competition_id"], comps[0]["season_id"]


def valid_uuid(v):
    try:
        return str(uuid.UUID(v))
    except (ValueError, TypeError):
        abort(404)


# ---------------------------------------------------------------- pages
@app.route("/")
def index():
    return render_template("index.html")


# ---------------------------------------------------------------- read API
@app.route("/api/health")
def health():
    try:
        query("SELECT 1")
        db_ok = True
    except psycopg2.Error:
        db_ok = False
    return jsonify({"database": db_ok, "ai": ai.status()})


@app.route("/api/competitions")
def competitions():
    return jsonify(analysis.competitions())


@app.route("/api/summary")
def summary():
    return jsonify(analysis.summary(*comp_args()))


@app.route("/api/matches")
def matches():
    return jsonify(analysis.matches(*comp_args()))


@app.route("/api/matches/<int:mid>")
def match(mid):
    data = analysis.match_full(mid)
    if not data:
        abort(404)
    data["probabilities"] = insights.probabilities(mid)
    data["scenarios"] = insights.match_scenarios(mid)
    return jsonify(data)


@app.route("/api/matches/<int:mid>/tactics")
def tactics(mid):
    data = analysis.tactics(mid) or abort(404)
    data["zones"] = insights.zones(mid)
    data["scenarios"] = insights.match_scenarios(mid)
    return jsonify(data)


@app.route("/api/insights")
def tournament_insights():
    return jsonify(insights.tournament(*comp_args()))


@app.route("/api/search-index")
def search_index():
    return jsonify(insights.search_index(*comp_args()))


@app.route("/api/quick")
def quick_list():
    return jsonify(insights.QUICK)


@app.route("/api/matches/<int:mid>/quick/<key>")
def quick(mid, key):
    text = insights.quick_answer(mid, key)
    if text is None:
        abort(404)
    return jsonify({"key": key, "question": insights.QUICK[key], "answer": text})


@app.route("/api/matches/<int:mid>/replay")
def replay(mid):
    return jsonify(analysis.replay(mid) or abort(404))


@app.route("/api/matches/<int:mid>/episodes")
def episodes(mid):
    data = analysis.episodes(mid)
    if data is None:
        abort(404)
    return jsonify(data)


@app.route("/api/episodes/<event_id>")
def episode(event_id):
    return jsonify(analysis.episode(valid_uuid(event_id)) or abort(404))


@app.route("/api/players")
def players():
    rows = analysis.players(*comp_args())
    q = request.args.get("q", "").strip().lower()
    team = request.args.get("team", type=int)
    group = request.args.get("group")
    if q:
        rows = [r for r in rows if q in r["name"].lower() or q in (r["nickname"] or "").lower()]
    if team:
        rows = [r for r in rows if r["team_id"] == team]
    if group:
        rows = [r for r in rows if r["group"] == group]
    sort = request.args.get("sort", "goals")
    if sort not in analysis.STAT_COLS and sort != "minutes":
        sort = "goals"
    rows = sorted(rows, key=lambda r: (-r[sort], -r["minutes"]))
    return jsonify(rows[:request.args.get("limit", 400, type=int)])


@app.route("/api/players/<int:pid>")
def player(pid):
    return jsonify(analysis.player(pid) or abort(404))


@app.route("/api/teams")
def teams():
    c, s = comp_args()
    return jsonify(query("""
        SELECT DISTINCT t.team_id, t.name, t.color_primary, t.color_secondary
        FROM teams t JOIN matches m ON t.team_id IN (m.home_team_id, m.away_team_id)
        WHERE m.competition_id = %s AND m.season_id = %s ORDER BY t.name""", (c, s)))


# ---------------------------------------------------------------- AI (streamed text)
def ai_response(kind, key, make_prompt, fallback=None):
    refresh = request.args.get("refresh") == "1"
    prompt = None if (not refresh and ai.cached(kind, key)) else make_prompt()
    gen = ai.stream(kind, key, prompt, refresh, fallback)
    return Response(stream_with_context(gen), mimetype="text/plain; charset=utf-8",
                    headers={"X-Accel-Buffering": "no", "Cache-Control": "no-cache"})


@app.route("/api/ai/match/<int:mid>", methods=["POST"])
def ai_match(mid):
    if not analysis.match(mid):
        abort(404)
    return ai_response("match", mid, lambda: ai.match_prompt(mid), lambda: ai.match_fallback(mid))


@app.route("/api/ai/player/<int:pid>", methods=["POST"])
def ai_player(pid):
    if not analysis.player(pid):
        abort(404)
    return ai_response("player", pid, lambda: ai.player_prompt(pid), lambda: ai.player_fallback(pid))


@app.route("/api/ai/episode/<event_id>", methods=["POST"])
def ai_episode(event_id):
    eid = valid_uuid(event_id)
    if not analysis.episode(eid):
        abort(404)
    return ai_response("episode", eid, lambda: ai.episode_prompt(eid), lambda: ai.episode_fallback(eid))


@app.route("/api/ai/ask/<int:mid>", methods=["POST"])
def ai_ask(mid):
    q = str((request.get_json(silent=True) or {}).get("question", "")).strip()
    if not 3 <= len(q) <= 300:
        raise BadRequest("Вопрос: от 3 до 300 символов")
    if not analysis.match(mid):
        abort(404)
    return ai_response("question", ai.question_key(mid, q), lambda: ai.ask_prompt(mid, q), ai.ask_fallback(mid))


# ---------------------------------------------------------------- notes (CRUD)
NOTE_SELECT = """
    SELECT n.note_id, n.match_id, n.player_id, n.event_id, n.author, n.title, n.body, n.tag,
           n.created_at, n.updated_at,
           COALESCE(p.nickname, p.name) AS player_name,
           h.name AS home, a.name AS away
    FROM notes n
    LEFT JOIN players p ON p.player_id = n.player_id
    LEFT JOIN matches m ON m.match_id = n.match_id
    LEFT JOIN teams h ON h.team_id = m.home_team_id
    LEFT JOIN teams a ON a.team_id = m.away_team_id
"""


def note_payload(partial=False):
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise BadRequest("Ожидается JSON")
    out = {}
    if "title" in data or not partial:
        title = str(data.get("title", "")).strip()
        if not 1 <= len(title) <= 120:
            raise BadRequest("Заголовок: от 1 до 120 символов")
        out["title"] = title
    if "body" in data or not partial:
        body = str(data.get("body", "")).strip()
        if len(body) > 4000:
            raise BadRequest("Текст: не больше 4000 символов")
        out["body"] = body
    if "author" in data or not partial:
        out["author"] = (str(data.get("author") or "Аналитик").strip() or "Аналитик")[:60]
    if "tag" in data or not partial:
        tag = data.get("tag", "idea")
        if tag not in ("idea", "mistake", "tactic", "star"):
            raise BadRequest("Неизвестная метка")
        out["tag"] = tag
    if not partial:
        for k in ("match_id", "player_id"):
            v = data.get(k)
            out[k] = int(v) if v not in (None, "") else None
        ev = data.get("event_id")
        out["event_id"] = str(uuid.UUID(ev)) if ev else None
        if not (out["match_id"] or out["player_id"] or out["event_id"]):
            raise BadRequest("Заметка должна относиться к матчу, игроку или эпизоду")
    return out


@app.route("/api/notes")
def notes_list():
    where, params = [], []
    for k in ("match_id", "player_id"):
        v = request.args.get(k, type=int)
        if v:
            where.append(f"n.{k} = %s")
            params.append(v)
    ev = request.args.get("event_id")
    if ev:
        where.append("n.event_id = %s")
        params.append(valid_uuid(ev))
    sql = NOTE_SELECT + (" WHERE " + " AND ".join(where) if where else "") + " ORDER BY n.updated_at DESC"
    return jsonify(query(sql, params))


@app.route("/api/notes", methods=["POST"])
def notes_create():
    n = note_payload()
    try:
        row = execute("""INSERT INTO notes (match_id, player_id, event_id, author, title, body, tag)
                         VALUES (%(match_id)s, %(player_id)s, %(event_id)s, %(author)s, %(title)s,
                                 %(body)s, %(tag)s)
                         RETURNING note_id""", n, returning=True)
    except psycopg2.errors.ForeignKeyViolation:
        raise BadRequest("Матч, игрок или эпизод не найден")
    return jsonify(query_one(NOTE_SELECT + " WHERE n.note_id = %s", (row["note_id"],))), 201


@app.route("/api/notes/<int:nid>", methods=["PUT"])
def notes_update(nid):
    n = note_payload(partial=True)
    if not n:
        raise BadRequest("Нечего обновлять")
    sets = ", ".join(f"{k} = %({k})s" for k in n)
    n["id"] = nid
    count = execute(f"UPDATE notes SET {sets}, updated_at = now() WHERE note_id = %(id)s", n)
    if not count:
        abort(404)
    return jsonify(query_one(NOTE_SELECT + " WHERE n.note_id = %s", (nid,)))


@app.route("/api/notes/<int:nid>", methods=["DELETE"])
def notes_delete(nid):
    if not execute("DELETE FROM notes WHERE note_id = %s", (nid,)):
        abort(404)
    return jsonify({"deleted": nid})


if __name__ == "__main__":
    ai.warmup()
    # Debug mode (auto-reload + in-browser debugger) only when FLASK_DEBUG=1.
    # Never turn it on while the site is shared through a tunnel: the debugger can run code.
    app.run(host="127.0.0.1", port=PORT, debug=os.getenv("FLASK_DEBUG") == "1", threaded=True)
