# Football League + AI

A local web app for a football league database. It shows player cards with
statistics, and lets the user add or delete players by typing a normal
sentence (for example *"добавь игрока Арман Кенжебек, нападающий, номер 19, в Кайрат"*).
A local AI model (Ollama) turns the sentence into SQL, the user confirms it,
and the server runs it on PostgreSQL.

## Architecture

```
Browser (templates/index.html, JavaScript fetch)
   │  HTTP / JSON
   ▼
Flask server (app.py) ──► Ollama (qwen2.5:3b)  — sentence → SQL
   │  psycopg2
   ▼
PostgreSQL (football_db)
```

| Layer    | Technology                       |
|----------|----------------------------------|
| Frontend | HTML, CSS, vanilla JavaScript    |
| Backend  | Python 3, Flask                  |
| Database | PostgreSQL 19, psycopg2 driver   |
| AI       | Ollama, model `qwen2.5:3b`       |

## Database

9 tables: `venues`, `sponsors`, `leagues`, `league_sponsors`, `teams`,
`players`, `statistics`, `matches`, `match_teams`.

```mermaid
erDiagram
    leagues ||--o{ teams : has
    leagues ||--o{ matches : has
    leagues ||--o{ league_sponsors : ""
    sponsors ||--o{ league_sponsors : ""
    teams ||--o{ players : has
    players ||--|| statistics : has
    venues ||--o{ matches : hosts
    matches ||--o{ match_teams : ""
    teams ||--o{ match_teams : ""
```

- `league_sponsors` and `match_teams` are many-to-many link tables with composite primary keys.
- `statistics.player_id` is `UNIQUE` → one statistics row per player.
- Foreign keys use `ON DELETE CASCADE` (statistics, link tables) or `ON DELETE SET NULL` (teams, players, matches).
- `CHECK` constraints: no negative points/wins/losses/draws, jersey number 1–99, capacity > 0.

Schema: [`db/schema.sql`](db/schema.sql). Sample data: [`db/seed.sql`](db/seed.sql).

## API

| Method | Endpoint        | What it does                                              |
|--------|-----------------|-----------------------------------------------------------|
| GET    | `/`             | The web page                                              |
| GET    | `/api/players`  | All players with team and statistics (SELECT with JOINs)  |
| POST   | `/api/command`  | `{"text": "..."}` → AI writes SQL → `{"sql": "..."}`       |
| POST   | `/api/run`      | `{"sql": "..."}` → runs the confirmed SQL → `{"message"}`  |

### Security

- The server only allows **one** `INSERT INTO` or `DELETE FROM` on `players` or
  `statistics` (`is_allowed()` in `app.py`). `DROP`, `UPDATE`, several
  statements joined with `;`, other tables, and `DELETE` without `WHERE`
  (which would delete every row) are rejected.
- The check runs both before showing the SQL and again before running it.
- The user must confirm the SQL before it runs.
- If a query fails, the transaction is rolled back. If the database is off,
  the API returns HTTP 503 with an error message.
- Database login is read from `.env`, which is not committed to Git.

## Setup (macOS)

1. **PostgreSQL** — install [Postgres.app](https://postgresapp.com) and start it.
2. **Ollama** — install [Ollama](https://ollama.com), then:
   ```bash
   ollama pull qwen2.5:3b
   ```
3. **Database**
   ```bash
   createdb football_db
   psql -d football_db -f db/schema.sql
   psql -d football_db -f db/seed.sql
   ```
4. **Python libraries**
   ```bash
   python3 -m venv .venv
   .venv/bin/pip install -r requirements.txt
   ```
5. **Configuration** — copy `.env.example` to `.env` and set `DB_USER`
   (your Mac username for Postgres.app, see `whoami`) and `DB_PASSWORD`.

### Environment variables

| Variable       | Default                                  |
|----------------|------------------------------------------|
| `DB_HOST`      | `localhost`                              |
| `DB_PORT`      | `5432`                                   |
| `DB_NAME`      | `football_db`                            |
| `DB_USER`      | `postgres`                               |
| `DB_PASSWORD`  | empty                                    |
| `OLLAMA_MODEL` | `qwen2.5:3b`                             |
| `OLLAMA_URL`   | `http://localhost:11434/api/generate`    |
| `PORT`         | `5001` (5000 is used by AirPlay on macOS)|

## Run

Start Postgres.app and Ollama, then:

```bash
.venv/bin/python app.py
```

Open <http://localhost:5001>. Stop with `Ctrl + C`.

## Demo

1. Type `добавь игрока Арман Кенжебек, нападающий, номер 19, в Кайрат` → **Отправить** → check the SQL → **Выполнить**. A new card appears.
2. In pgAdmin run `SELECT * FROM players ORDER BY player_id;` — the new row is there.
3. Type `удали игрока Арман Кенжебек` → run it → the card and the row disappear.
4. Type `удали таблицу players` → the server blocks it.
