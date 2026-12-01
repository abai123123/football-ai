# PitchLab — Technical Documentation

Authors: **Abay, Zakir** · Repository: https://github.com/abai123123/football-ai · Version 2.0 (branch `main`)

Contents: 1. Architecture · 2. Database (ER diagram, schema, entities) ·
3. API · 4. Frontend–backend interaction · 5. Database configuration ·
6. Installation, dependencies, environment variables · 7. Deployment ·
8. Testing procedure and results

---

## 1. Architecture

![Architecture](img/architecture.png)

| Module | File(s) | Role |
|--------|---------|------|
| Frontend | `templates/index.html`, `static/css/style.css`, `static/js/*.js` | Single-page app: router (`app.js`), pages (`match.js`, `player.js`), 3D (`stage.js`, `figures.js`, `tactics3d.js`, `episode3d.js`), charts (`charts.js`), themes (`themes.js`), API client (`api.js`) |
| Backend | `app.py` | Flask routes, input validation, error handlers (400 / 404 / 503), JSON encoding |
| Data access | `db.py` | `.env` loading, `ThreadedConnectionPool`, `query()`, `query_one()`, `execute()` |
| Analytics | `analysis.py`, `insights.py` | Match/team/player statistics, tactics, replay data, episode detection and advice, probabilities, zones, attack channels, search index |
| AI | `ai.py` | Prompts for Ollama, streaming, caching in `ai_reports`, rule-based fallback, warm-up |
| ETL | `scripts/import_statsbomb.py` | Downloads StatsBomb JSON, inserts one match per transaction |
| Tools | `scripts/pregenerate_ai.py`, `scripts/make_diagrams.py`, `share.sh` | Demo preparation, documentation diagrams, public link |

**Technologies:** Python 3.9, Flask 3.1, psycopg2 2.9 · PostgreSQL 19 (Postgres.app) ·
JavaScript ES modules, Three.js 0.170 (vendored, works offline), SVG/Canvas charts ·
Ollama with `qwen2.5:3b` · pytest 8.

**How the frontend and backend communicate:** the browser calls the REST API with
`fetch()` and receives JSON. AI texts are streamed as plain text chunks
(`ReadableStream`), so the answer appears word by word. There is no server-side
HTML rendering except the single page shell.

---

## 2. Database

![ER diagram](img/er-diagram.png)

**DBMS: PostgreSQL.** The data is strongly relational (match ↔ teams ↔ players ↔
events), needs foreign keys and `CHECK` constraints for consistency, the
statistics use aggregate `FILTER (WHERE …)` clauses, flexible event details fit
`JSONB`, and it runs free and locally (Postgres.app).

**Normalization (3NF):** every fact is stored once. Team and player names live
only in `teams` / `players`; matches reference them by id. Many-to-many relations
use link tables with composite keys (`lineups` = match ↔ player,
`formation_positions` = formation ↔ player). Derived numbers (goals, passes …)
are not stored but computed by the view `player_match_stats`.

### Entities

| Table | Primary key | Foreign keys | Main constraints | Description |
|-------|-------------|--------------|------------------|-------------|
| `competitions` | `(competition_id, season_id)` | — | `NOT NULL` names | One tournament season (FIFA World Cup 2022). |
| `teams` | `team_id` | — | `UNIQUE name`, `CHECK` colour format `#RRGGBB` | National teams with kit colours for 3D. |
| `players` | `player_id` | — | `NOT NULL name` | 829 players; `nickname` is the short known name. |
| `matches` | `match_id` | `(competition_id, season_id)` → competitions `ON DELETE CASCADE`; `home_team_id`, `away_team_id` → teams | scores `≥ 0`, `home_team_id <> away_team_id` | 64 matches, score, stage, stadium, referee, managers. |
| `lineups` | `(match_id, player_id)` | match `CASCADE`, player, team | shirt 0–99, position 1–25, minutes ≥ 0 | Who played, minutes, starter flag, cards. |
| `formations` | `formation_id` (SERIAL) | match `CASCADE`, team | `kind IN ('Starting XI','Tactical Shift')` | Formation and every tactical change. |
| `formation_positions` | `(formation_id, player_id)` | formation `CASCADE`, player | position 1–25 | Player slots in a formation. |
| `events` | `event_id` (UUID) | match `CASCADE`, team, player, recipient, possession team | `xg BETWEEN 0 AND 1`, `UNIQUE (match_id, idx)` | 234 266 actions with coordinates (120 × 80 pitch), outcome, xG, `details JSONB`. Indexes on `(match_id, type)` and `player_id`. |
| `freeze_frames` | `(event_id, player_id)` | event `CASCADE`, player | — | Positions of all visible players at each shot (20 327 rows). |
| `notes` | `note_id` (SERIAL) | match / player / event, all `CASCADE`, nullable | title not empty, body ≤ 4000, `tag IN (…)` | Analyst notes — full CRUD from the site. |
| `ai_reports` | `report_id` (SERIAL) | — | `subject_type IN (…)`, `UNIQUE (subject_type, subject_key, model)` | Cached AI texts and answers. |
| view `player_match_stats` | — | — | excludes `period = 5` (shoot-out) | Per player per match: touches, passes, goals, xG, tackles … |

### Consistency and concurrency

- One match is imported in **one transaction**: either all its rows are written or none.
- Re-import deletes the old rows of the match first (`DELETE … WHERE match_id`), cascading to dependants.
- `ai_reports` uses `INSERT … ON CONFLICT DO UPDATE` (upsert), so two requests that
  generate the same report at the same time cannot create duplicates.
- Every web request takes its own connection from the pool; `db.connection()` commits
  on success and rolls back on any exception.
- If a query fails with a constraint error the transaction is rolled back and the API returns HTTP 400.

### Example queries

```sql
-- top scorers (shoot-out penalties excluded by the view)
SELECT p.name, SUM(s.goals) AS goals, ROUND(SUM(s.xg), 2) AS xg
FROM player_match_stats s JOIN players p USING (player_id)
GROUP BY p.name ORDER BY goals DESC LIMIT 5;

-- one match with both team names
SELECT m.match_id, h.name AS home, a.name AS away, m.home_score, m.away_score
FROM matches m
JOIN teams h ON h.team_id = m.home_team_id
JOIN teams a ON a.team_id = m.away_team_id
WHERE m.stage = 'Final';

-- notes written on the website
SELECT note_id, title, tag, created_at FROM notes ORDER BY created_at DESC;
```

---

## 3. API

Base URL `http://localhost:5001/api`. All responses are JSON unless noted.

| Method | Endpoint | Description | Main SQL |
|--------|----------|-------------|----------|
| GET | `/health` | `{"database": true, "ai": {...}}` | `SELECT 1` |
| GET | `/competitions` | Imported tournaments | `competitions LEFT JOIN matches` |
| GET | `/summary` | Totals, leaders, featured matches | view + `events` aggregates |
| GET | `/matches` | All matches with xG | `matches JOIN teams` + sub-queries on `events` |
| GET | `/matches/<id>` | Match, team stats, lineups, formations, shots, probabilities, attack channels | several `SELECT … FILTER` |
| GET | `/matches/<id>/tactics` | Average positions, pass network, heatmaps, risk/pressing zones | `AVG(x), AVG(y) … GROUP BY player` |
| GET | `/matches/<id>/replay` | Compact event list for the 3D replay | `events ORDER BY period, idx` |
| GET | `/matches/<id>/episodes` | Goals, big chances, mistakes before shots | `events` (shots + losses) |
| GET | `/episodes/<uuid>` | Attack chain, freeze frame, advice for every player | `events`, `freeze_frames`, `lineups` |
| GET | `/players?q=&team=&group=&sort=&limit=` | Players with tournament totals | `lineups` + view, `MODE() WITHIN GROUP` |
| GET | `/players/<id>` | Profile, radar percentiles, heatmap, matches, shots | view + `events` |
| GET | `/teams` | Teams of the tournament | `teams JOIN matches` |
| GET | `/insights` | Goals vs xG per team, expected points, finishers | aggregates + probabilities |
| GET | `/search-index` | Matches, players, goals for the search box | |
| GET | `/quick` · `/matches/<id>/quick/<key>` | Ready questions / answers computed from the DB | |
| POST | `/ai/match/<id>` · `/ai/player/<id>` · `/ai/episode/<uuid>` | AI text, **streamed** (`text/plain`); `?refresh=1` regenerates | `ai_reports` cache |
| POST | `/ai/ask/<match_id>` | `{"question": "..."}` → AI answer from match data (streamed) | |
| GET | `/notes?match_id=&player_id=&event_id=` | List notes | `notes LEFT JOIN players, matches, teams` |
| POST | `/notes` | Create a note → **201** | `INSERT … RETURNING` |
| PUT | `/notes/<id>` | Update title / body / tag / author | `UPDATE … SET updated_at = now()` |
| DELETE | `/notes/<id>` | Delete a note | `DELETE` |

**Errors:** `400 {"error": "…"}` invalid input or constraint violation ·
`404` unknown id · `503` database not reachable (`psycopg2.OperationalError` handler).

**Example**

```bash
curl -X POST localhost:5001/api/notes -H 'Content-Type: application/json' \
     -d '{"title":"Weak left side","body":"Messi lost the ball before 80'\''","tag":"mistake","match_id":3869685}'
# 201 {"note_id": 7, "title": "Weak left side", "home": "Argentina", "away": "France", ...}

curl localhost:5001/api/matches/1
# 404 {"error": "Не найдено"}
```

### Security

- **SQL injection:** every query uses parameters (`%s`); tested with a `'); DROP TABLE notes; --` title.
- **Validation:** `note_payload()` checks types, lengths, allowed tags, that a note is linked to something; the database repeats the checks with `CHECK` and foreign keys.
- **Secrets:** database login only in `.env` (in `.gitignore`); `.env.example` has no secrets.
- **Debug mode** is off by default (`FLASK_DEBUG=1` only for local development), so the Werkzeug debugger can never be reached through the public link.
- **AI** only receives numbers prepared by the server; it cannot run SQL.
- **Authentication/authorization:** the app is a single-user local tool and has no login; when shared, anyone with the link can write notes. This is a known limitation (see the report, "Future work").

---

## 4. Frontend–backend interaction

![Request trace](img/request-trace.png)

Trace of one request (creating a note), as required for the defence:

1. **User action:** the user fills the note form on the match page and clicks «Сохранить» (`static/js/notes.js`, `notesWidget`).
2. **Frontend:** `send("POST", "/notes", {...})` in `static/js/api.js` sends JSON with `fetch`.
3. **Backend:** `notes_create()` in `app.py` → `note_payload()` validates the input.
4. **Database query:** `INSERT INTO notes (…) VALUES (…) RETURNING note_id` through `db.execute()`.
5. **Database response:** PostgreSQL checks `CHECK` and foreign keys, commits and returns the new id (or raises `ForeignKeyViolation`).
6. **Backend processing:** the note is re-read with team / player names (`NOTE_SELECT`) and returned with **201**; errors become **400** / **503**.
7. **Frontend:** shows a toast and reloads the list with `GET /api/notes?match_id=…`; the row is also visible in pgAdmin.

Read path example (3D tactics): `matchPage()` → `GET /api/matches/<id>/tactics` →
`analysis.tactics()` runs `AVG(x), AVG(y) … GROUP BY player` → JSON → `TacticsView`
places 3D players at those coordinates.

---

## 5. Database configuration

- Server: Postgres.app (PostgreSQL 19), `localhost:5432`, data directory `~/Library/Application Support/Postgres/var-19`.
- Database `football_db`, user = macOS user name, local trust authentication (no password on localhost).
- Schema: `psql -d football_db -f db/schema.sql` (drops and recreates all tables).
- Connection pool: `ThreadedConnectionPool(1, 10)`, `connect_timeout = 5 s`; a broken pool is reset automatically.
- Size: about 70 MB for the World Cup 2022.

---

## 6. Installation, dependencies, environment variables

```bash
# 0. get the code
git clone https://github.com/abai123123/football-ai.git && cd football-ai
# 1. PostgreSQL (Postgres.app) and Ollama installed and running
ollama pull qwen2.5:3b
# 2. database
createdb football_db
psql -d football_db -f db/schema.sql
# 3. Python
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt -r requirements-dev.txt
cp .env.example .env            # set DB_USER (whoami) and DB_PASSWORD
# 4. data (~250 MB download, 2–3 min)
.venv/bin/python scripts/import_statsbomb.py
# 5. run
.venv/bin/python app.py         # http://localhost:5001
```

| Package | Version | Purpose |
|---------|---------|---------|
| Flask | 3.1.3 | web server and API |
| psycopg2-binary | 2.9.12 | PostgreSQL driver |
| pytest (dev) | 8.3.4 | tests |
| Three.js | 0.170.0 | 3D (file in `static/vendor/three`) |

| Variable | Default | Meaning |
|----------|---------|---------|
| `DB_HOST`, `DB_PORT`, `DB_NAME` | `localhost`, `5432`, `football_db` | database address |
| `DB_USER`, `DB_PASSWORD` | `postgres`, empty | database login |
| `OLLAMA_MODEL`, `OLLAMA_HOST` | `qwen2.5:3b`, `http://localhost:11434` | local AI |
| `AI_TIMEOUT` | `30` | seconds before the rule-based fallback |
| `PORT` | `5001` | web port (5000 is AirPlay on macOS) |
| `FLASK_DEBUG` | off | `1` only for local development |
| `STATSBOMB_URL` | GitHub raw URL | data source |

---

## 7. Deployment

- **Local (default):** `python app.py`, open `http://localhost:5001`.
- **Public demo link:** `./share.sh` starts the app without debug mode and a Cloudflare quick tunnel; it prints an address like `https://xxxx.trycloudflare.com`, valid while the laptop and the script run.
- **Before a demo:** `python scripts/pregenerate_ai.py --players 10` stores AI texts for the final so they open instantly.
- **Production** (not done): a managed PostgreSQL, gunicorn behind HTTPS, and a hosted LLM instead of Ollama.

---

## 8. Testing procedure and results

Automated tests (`tests/`, pytest) run against the real `football_db`:

| File | What is tested |
|------|----------------|
| `test_database.py` | data imported (64 matches, 32 teams, > 200 000 events); real final score; view excludes shoot-outs (Mbappé 8, Messi 7 goals); foreign key, `CHECK` and `UNIQUE` violations are rejected; `ON DELETE CASCADE` (inside a rolled-back transaction) |
| `test_api.py` | every read endpoint; notes **Create / Read / Update / Delete**; validation errors → 400; unknown ids → 404; SQL-injection attempt is stored as text; **database down → 503**; **Ollama down → rule-based fallback**; question validation |
| `test_analysis.py` | probability maths (convolution, Poisson), chance-quality model, geometry helpers, rating bounds, attack channels |

Run: `.venv/bin/python -m pytest tests -v`

**Result: 30 passed, 0 failed** (1.5 s). Full log: [TEST_RESULTS.md](TEST_RESULTS.md).

Manual checks done in the browser: all pages, 5 themes, 3D tactics layers, replay
(60 fps, slow motion on goals, first-person view), episodes, search, compare,
notes CRUD and its rows in pgAdmin, public link from another network.
