import json
import re
import urllib.request

import psycopg2
from flask import Flask, jsonify, render_template, request

# ---------- настройки ----------
DB = {
    "host": "localhost",
    "port": 5432,
    "dbname": "project",
    "user": "postgres",   # или имя пользователя Mac (команда whoami)
    "password": "",   # '' если без пароля
}
MODEL = "qwen2.5:3b"      # модель в Ollama
OLLAMA_URL = "http://localhost:11434/api/generate"

app = Flask(__name__)


def query(sql, params=None):
    conn = psycopg2.connect(**DB)
    cur = conn.cursor()
    cur.execute(sql, params)
    rows = cur.fetchall()
    cols = [c[0] for c in cur.description]
    conn.close()
    return [dict(zip(cols, r)) for r in rows]


def ask_llm(prompt):
    data = json.dumps({"model": MODEL, "prompt": prompt, "stream": False}).encode()
    req = urllib.request.Request(OLLAMA_URL, data=data,
                                 headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=300) as resp:
        return json.loads(resp.read())["response"]


def clean_sql(text):
    # убираем ```sql ... ``` если модель их добавила
    text = text.replace("```sql", "").replace("```", "").strip()
    return text.rstrip(";").strip()


def is_allowed(sql):
    # разрешаем только INSERT и DELETE в таблицах players и statistics
    if ";" in sql:
        return False
    return re.match(r"^(INSERT\s+INTO|DELETE\s+FROM)\s+(players|statistics)\b",
                    sql, re.IGNORECASE) is not None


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
    text = request.json["text"]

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
        return jsonify({"error": "Ollama не отвечает: " + str(e)})

    if not is_allowed(sql):
        return jsonify({"error": "Запрещенная команда: " + sql})
    return jsonify({"sql": sql})


@app.route("/api/run", methods=["POST"])
def run():
    sql = request.json["sql"]
    if not is_allowed(sql):
        return jsonify({"error": "Запрещенная команда"})
    try:
        conn = psycopg2.connect(**DB)
        cur = conn.cursor()
        cur.execute(sql)
        conn.commit()
        count = cur.rowcount
        conn.close()
    except Exception as e:
        return jsonify({"error": str(e)})
    return jsonify({"message": f"Готово, изменено строк: {count}"})


if __name__ == "__main__":
    app.run(port=5001, debug=True)
