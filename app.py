import json
import os
import re
import urllib.request

import psycopg2
from flask import Flask, jsonify, render_template, request


# ---------- settings ----------
def load_env(path=".env"):
    # read KEY=VALUE lines from .env into environment variables
    full = os.path.join(os.path.dirname(os.path.abspath(__file__)), path)
    if not os.path.exists(full):
        return
    with open(full, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                key, value = line.split("=", 1)
                os.environ.setdefault(key.strip(), value.strip())


load_env()

DB = {
    "host": os.getenv("DB_HOST", "localhost"),
    "port": int(os.getenv("DB_PORT", "5432")),
    "dbname": os.getenv("DB_NAME", "football_db"),
    "user": os.getenv("DB_USER", "postgres"),
    "password": os.getenv("DB_PASSWORD", ""),
    "connect_timeout": 5,
}
MODEL = os.getenv("OLLAMA_MODEL", "qwen2.5:3b")
OLLAMA_URL = os.getenv("OLLAMA_URL", "http://localhost:11434/api/generate")
PORT = int(os.getenv("PORT", "5001"))

app = Flask(__name__)


# ---------- database ----------
def query(sql, params=None):
    # run a SELECT and return rows as a list of dicts
    conn = psycopg2.connect(**DB)
    try:
        cur = conn.cursor()
        cur.execute(sql, params)
        rows = cur.fetchall()
        cols = [c[0] for c in cur.description]
        return [dict(zip(cols, r)) for r in rows]
    finally:
        conn.close()


@app.errorhandler(psycopg2.OperationalError)
def db_unavailable(e):
    # database is off or login is wrong
    return jsonify({"error": "База данных недоступна: " + str(e).strip()}), 503


# ---------- AI ----------
def ask_llm(prompt):
    data = json.dumps({"model": MODEL, "prompt": prompt, "stream": False}).encode()
    req = urllib.request.Request(OLLAMA_URL, data=data,
                                 headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=300) as resp:
        return json.loads(resp.read())["response"]


def clean_sql(text):
    # remove ```sql ... ``` if the model added it
    text = text.replace("```sql", "").replace("```", "").strip()
    return text.rstrip(";").strip()


def is_allowed(sql):
    # only one INSERT or DELETE on players / statistics is allowed
    if ";" in sql:
        return False
    if not re.match(r"^(INSERT\s+INTO|DELETE\s+FROM)\s+(players|statistics)\b",
                    sql, re.IGNORECASE):
        return False
    # DELETE without WHERE would remove every row
    if re.match(r"^DELETE", sql, re.IGNORECASE) and not re.search(r"\bWHERE\b", sql, re.IGNORECASE):
        return False
    return True


# ---------- routes ----------
@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/players")
def players():
    rows = query("""
        SELECT p.player_id, p.full_name, p.position, p.jersey_number,
               TO_CHAR(p.date_of_birth, 'DD.MM.YYYY') AS birth,
               t.name AS team,
               s.points, s.wins, s.losses, s.draws, s.rank
        FROM players p
        LEFT JOIN teams t ON p.team_id = t.team_id
        LEFT JOIN statistics s ON p.player_id = s.player_id
        ORDER BY p.player_id""")
    return jsonify(rows)


@app.route("/api/command", methods=["POST"])
def command():
    text = (request.get_json(silent=True) or {}).get("text", "").strip()
    if not text:
        return jsonify({"error": "Пустая команда"}), 400

    teams = query("SELECT team_id, name FROM teams ORDER BY team_id")
    plist = query("SELECT player_id, full_name FROM players ORDER BY player_id")
    teams_text = "\n".join(f"{t['team_id']} = {t['name']}" for t in teams)
    players_text = "\n".join(f"{p['player_id']} = {p['full_name']}" for p in plist)

    prompt = f"""You write PostgreSQL for a football database.
Tables:
players(player_id SERIAL, team_id INT, full_name VARCHAR, date_of_birth DATE, position VARCHAR, jersey_number INT)
statistics(stat_id SERIAL, player_id INT, points INT, wins INT, losses INT, draws INT, rank INT)

Teams (team_id = name):
{teams_text}

Players (player_id = name):
{players_text}

Positions are in Russian: 'Нападающий', 'Полузащитник', 'Защитник', 'Вратарь'.
Never write player_id or stat_id in INSERT, they are automatic.
Only INSERT INTO or DELETE FROM players/statistics are allowed.
Return ONLY one SQL statement, no explanation.

Request: {text}
SQL:"""

    try:
        sql = clean_sql(ask_llm(prompt))
    except Exception as e:
        return jsonify({"error": "Ollama не отвечает: " + str(e)}), 502

    if not is_allowed(sql):
        return jsonify({"error": "Запрещенная команда: " + sql}), 400
    return jsonify({"sql": sql})


@app.route("/api/run", methods=["POST"])
def run():
    sql = (request.get_json(silent=True) or {}).get("sql", "")
    if not is_allowed(sql):
        return jsonify({"error": "Запрещенная команда"}), 400
    conn = None
    try:
        conn = psycopg2.connect(**DB)
        cur = conn.cursor()
        cur.execute(sql)
        conn.commit()
        count = cur.rowcount
    except psycopg2.Error as e:
        if conn:
            conn.rollback()  # nothing is saved if the query fails
        return jsonify({"error": str(e).strip()}), 400
    finally:
        if conn:
            conn.close()
    return jsonify({"message": f"Готово, изменено строк: {count}"})


if __name__ == "__main__":
    app.run(port=PORT, debug=True)
