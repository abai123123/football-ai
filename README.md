# PitchLab — 3D football analytics on real data

**Authors:** Abay, Zakir · **Repository:** https://github.com/abai123123/football-ai

A local web app that analyses **real matches of the FIFA World Cup 2022**
(64 matches, 234 000 events) from **StatsBomb Open Data**:

- **3D tactics** of every match: starting formation, real average positions,
  pass network, shots with xG and ball flight, team heatmaps.
- **3D match replay** rebuilt from the event data (ball path, players, ticker, score).
- **Episodes and mistakes**: goals, big chances, and ball losses that led to
  shots. For each episode, every visible player gets a verdict
  (correct / could be better / mistake) and a 3D arrow to where they should
  have been.
- **Player pages** with an animated 3D model (team kit and shirt number),
  a percentile radar, a heatmap and match ratings.
- **Local AI (Ollama)** writes match analysis, scouting reports and episode
  breakdowns in Russian; answers are cached in the database.
- **Analyst notes** with full CRUD.
- **Smart 3D layers**: pressing zones, risk zones (ball losses that led to an
  opponent shot, as 3D columns), attack channels (left / centre / right arrows sized by xG).
- **Replay extras**: slow-motion camera on every goal, first-person view
  ("глазами игрока") from any player's head, camera following the ball.
- **Expected vs real**: deserved result per match (exact probabilities from all
  shots' xG), pre-match forecast from earlier matches, tournament page with
  goals-vs-xG chart, finishers / wasters, and a "fairness table" of points vs expected points.
- **Ask the match**: ready questions answered straight from PostgreSQL (instant,
  no AI) and free questions answered by Ollama from the match data.
- **Search** (`Cmd/Ctrl + K` or `/`): any match, player or goal; Cyrillic names
  find Latin ones («месси» → Messi). Goals open the episode in 3D.
- **Head-to-head** player comparison: radar, mirrored bars, per-90 / total /
  their common match, two 3D models side by side.
- **Demo safety for AI**: saved answers open instantly; if Ollama is off or
  silent for 30 s, a rule-based analysis built from the same numbers is shown.
- **5 themes**: night stadium, day, New Year (snow, trees, Santa hat),
  Halloween (pumpkins, bats, fog), neon. The 3D scenes change with the theme.

## Documents for the defense

| Document | File |
|----------|------|
| Project report (Word) | [docs/PitchLab_Report.docx](docs/PitchLab_Report.docx) |
| Slides (PowerPoint, with speaker notes) | [docs/PitchLab_Slides.pptx](docs/PitchLab_Slides.pptx) |
| Technical documentation | [docs/TECHNICAL.md](docs/TECHNICAL.md) |
| Test results | [docs/TEST_RESULTS.md](docs/TEST_RESULTS.md) |
| Speech script: who says what, word for word (English + Russian) | [docs/SPEECH_SCRIPT.md](docs/SPEECH_SCRIPT.md) · [Word](docs/PitchLab_Speech.docx) |
| Defense guide: Q&A, demo script, request trace (Russian) | [docs/DEFENSE_GUIDE.md](docs/DEFENSE_GUIDE.md) |
| Diagrams | [docs/img/](docs/img/) — `er-diagram`, `architecture`, `request-trace` |

Rebuild them with `scripts/make_diagrams.py`, `scripts/build_report.py`, `scripts/build_slides.py`
(needs `requirements-dev.txt`).

![ER diagram](docs/img/er-diagram.png)

## Architecture

```
Browser: templates/index.html + static/js (ES modules, Three.js)
   │  fetch() JSON / streamed text
   ▼
Flask (app.py) ── analysis.py  (SQL + Python analysis)
   │             └ ai.py        ──► Ollama (qwen2.5:3b, localhost:11434)
   │  psycopg2 connection pool (db.py)
   ▼
PostgreSQL: football_db
   ▲
scripts/import_statsbomb.py  ◄── StatsBomb Open Data (GitHub, JSON)
```

| Layer    | Technology |
|----------|------------|
| Frontend | HTML, CSS, vanilla JavaScript modules, Three.js 0.170 (stored in `static/vendor`) |
| Backend  | Python 3, Flask 3 |
| Database | PostgreSQL 19 (Postgres.app), psycopg2 with a connection pool |
| AI       | Ollama, model `qwen2.5:3b` |
| Data     | StatsBomb Open Data: events, lineups, shot freeze frames |

### Files

| File | Role |
|------|------|
| `app.py` | Flask routes (JSON API), validation, error handling |
| `db.py` | `.env` loading, connection pool, `query()` / `execute()` |
| `analysis.py` | match stats, tactics, replay data, episode detection, per-player advice, player profiles |
| `ai.py` | prompts for Ollama, streaming, caching in `ai_reports`, rule-based fallbacks, warm-up |
| `insights.py` | risk/pressing zones, attack scenarios, win probabilities, tournament xG, search index, quick answers |
| `scripts/pregenerate_ai.py` | generate AI texts before a demo |
| `share.sh` | public link through a Cloudflare quick tunnel |
| `scripts/import_statsbomb.py` | ETL: download JSON → insert into PostgreSQL |
| `db/schema.sql` | tables, constraints, indexes, view |
| `static/js/stage.js` | 3D stadium, pitch, lights, theme effects |
| `static/js/figures.js` | 3D footballer with joints and animations, ball, arrows |
| `static/js/tactics3d.js` | match tactics layers and replay |
| `static/js/episode3d.js` | episode replay and "what should have happened" |
| `static/js/app.js`, `match.js`, `player.js` | pages and router |

## Database

Why PostgreSQL: relational data with many links (match ↔ team ↔ player ↔ event),
strong constraints and foreign keys, `JSONB` for event details,
`FILTER (WHERE …)` aggregates for statistics, and a free local server.

```mermaid
erDiagram
    competitions ||--o{ matches : has
    teams ||--o{ matches : "home / away"
    matches ||--o{ lineups : ""
    players ||--o{ lineups : ""
    teams ||--o{ lineups : ""
    matches ||--o{ formations : ""
    formations ||--o{ formation_positions : ""
    players ||--o{ formation_positions : ""
    matches ||--o{ events : ""
    players ||--o{ events : "player / recipient"
    teams ||--o{ events : ""
    events ||--o{ freeze_frames : "shot moment"
    players ||--o{ freeze_frames : ""
    matches ||--o{ notes : ""
    players ||--o{ notes : ""
    events ||--o{ notes : ""
```

| Table | Rows (WC 2022) | Description |
|-------|-----------|-------------|
| `competitions` | 1 | PK `(competition_id, season_id)` |
| `teams` | 32 | kit colours with a `CHECK` on the hex format |
| `players` | 829 | |
| `matches` | 64 | FKs to teams and competition, `CHECK home <> away` |
| `lineups` | 3 244 | PK `(match_id, player_id)`, minutes, cards |
| `formations`, `formation_positions` | | starting XI and tactical shifts |
| `events` | 234 266 | every action: type, coordinates, xG, `details JSONB` |
| `freeze_frames` | 20 327 | positions of all players at each shot |
| `notes` | | analyst notes (CRUD from the website) |
| `ai_reports` | | AI texts and answers, `UNIQUE (subject_type, subject_key, model)` |
| view `player_match_stats` | | per-player per-match numbers computed from `events` |

Consistency: foreign keys everywhere, `ON DELETE CASCADE` for data owned by a
match, `CHECK` constraints (scores ≥ 0, xG 0–1, shirt number 0–99, note tag),
the import of one match runs in **one transaction** (all or nothing), and
re-importing a match deletes its old rows first.

## API

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/health` | database and Ollama status |
| GET | `/api/competitions` | imported tournaments |
| GET | `/api/summary` | totals, leaders, featured matches |
| GET | `/api/matches` | all matches of the tournament |
| GET | `/api/matches/<id>` | match, team stats, lineups, formations, shots |
| GET | `/api/matches/<id>/tactics` | average positions, pass network, heatmaps |
| GET | `/api/matches/<id>/replay` | compact event list for the 3D replay |
| GET | `/api/matches/<id>/episodes` | goals, chances, mistakes |
| GET | `/api/episodes/<event_id>` | episode detail: attack chain, freeze frame, advice |
| GET | `/api/players?q=&team=&group=&sort=` | players with tournament stats |
| GET | `/api/players/<id>` | profile, radar percentiles, heatmap, matches |
| GET | `/api/teams` | teams of the tournament |
| GET | `/api/insights` | expected vs real for all teams and players |
| GET | `/api/search-index` | matches, players and goals for the search |
| GET | `/api/quick` · `/api/matches/<id>/quick/<key>` | ready questions / their answers computed from the DB |
| POST | `/api/ai/ask/<match_id>` | `{"question": "..."}` → AI answer from the match data (streamed) |
| POST | `/api/ai/match/<id>` · `/api/ai/player/<id>` · `/api/ai/episode/<id>` | AI text (streamed); `?refresh=1` to regenerate |
| GET / POST | `/api/notes` | list (filter by match/player/event) / create |
| PUT / DELETE | `/api/notes/<id>` | update / delete |

Errors: `400` with a message for invalid input, `404` for unknown ids,
`503` when PostgreSQL is not running.

### Security

- All SQL uses parameters (`%s`), never string concatenation of user input.
- Notes are validated on the server (length, allowed tags, existing match/player).
- The AI only **reads** prepared numbers; it cannot run SQL.
- The database login is in `.env`, which is not committed.
- The app listens on `localhost` only.

### How the probabilities are computed

- **Deserved result**: each shot is an independent chance with probability = its xG.
  The exact distribution of goals for each team is built by convolution, then
  P(win), P(draw), P(loss) are summed over all score pairs (`insights._dist_from_shots`).
- **Pre-match forecast**: expected goals = (team's average xG for + opponent's
  average xG against) / 2 over earlier matches of the tournament, then a Poisson model.
- **Expected points**: 3 × P(win) + 1 × P(draw) per match, summed.
- **Risk zones**: the last ball loss (lost duel, bad touch, error, failed pass)
  of a team within 20 s before the opponent's shot, counted per 10 × 10-yard cell.
- **Attack channel**: where the attack first entered the final third (left / centre / right third of the width).

### How the advice in an episode is computed

From the freeze frame (positions of all players at the shot) in `analysis.py`:

- **Shooter**: chance quality from each teammate's spot (angle to goal, distance,
  defenders in the shooting cone, open passing lane). If a pass was clearly
  better, it is suggested.
- **Goalkeeper**: distance from the ideal spot on the line between the ball and the centre of the goal.
- **Nearest defender**: distance to the shooter (over 3 yards counts as not closing the shot).
- **Marking**: unmarked attackers in the box and the defender who should have marked them.
- **Recovery**: defenders far behind the ball.
- **Mistake before the shot**: ball loss, bad first touch or failed pass in own half within 20 s.

## Setup (macOS)

0. Get the code:
   ```bash
   git clone https://github.com/abai123123/football-ai.git
   cd football-ai
   ```
1. Install [Postgres.app](https://postgresapp.com) and start it.
2. Install [Ollama](https://ollama.com), then `ollama pull qwen2.5:3b`.
3. Database and Python:
   ```bash
   createdb football_db
   psql -d football_db -f db/schema.sql
   python3 -m venv .venv
   .venv/bin/pip install -r requirements.txt
   cp .env.example .env        # set DB_USER to your Mac username (whoami)
   ```
4. Import real data (about 250 MB download, 2–3 minutes):
   ```bash
   .venv/bin/python scripts/import_statsbomb.py
   # optional, UEFA Euro 2024:
   .venv/bin/python scripts/import_statsbomb.py --competition 55 --season 282
   ```
5. Optional, before a demo: `.venv/bin/python scripts/pregenerate_ai.py --players 10`
6. Run: `.venv/bin/python app.py` → <http://localhost:5001>

### Environment variables

| Variable | Default |
|----------|---------|
| `DB_HOST` / `DB_PORT` / `DB_NAME` | `localhost` / `5432` / `football_db` |
| `DB_USER` / `DB_PASSWORD` | `postgres` / empty |
| `OLLAMA_MODEL` | `qwen2.5:3b` |
| `OLLAMA_HOST` | `http://localhost:11434` |
| `PORT` | `5001` (5000 is used by AirPlay on macOS) |
| `AI_TIMEOUT` | `30` — seconds to wait for Ollama before the rule-based fallback |
| `FLASK_DEBUG` | off; `1` only for local development, never with `share.sh` |
| `STATSBOMB_URL` | GitHub raw URL of StatsBomb Open Data |

## Public link (Cloudflare quick tunnel)

```bash
./share.sh
```

Starts the site without debug mode and prints a temporary address like
`https://xxxx.trycloudflare.com`. It works while the terminal is open and the
laptop is on; every start gives a new address. `cloudflared` is stored in
`.tools/` (not in Git): download `cloudflared-darwin-arm64.tgz` from
<https://github.com/cloudflare/cloudflared/releases>.

Anyone with the link can read the site, write/delete notes and start AI requests,
so share it only with people you trust and stop it with `Ctrl+C` after the demo.
Never run the shared site with `FLASK_DEBUG=1`.

## Tests

```bash
.venv/bin/python -m pytest tests -v
```

30 tests (database constraints, API, notes CRUD, errors, analysis maths) — all pass, see [docs/TEST_RESULTS.md](docs/TEST_RESULTS.md).

## Demo script

1. Home page → "Разобрать финал" (Argentina 3:3 France).
2. **3D-тактика**: switch "Реальная / Схема", turn on the pass network and shots,
   then "Повтор матча".
3. **Эпизоды и ошибки** → 80' Mbappé: the attack starts with Messi losing the ball;
   press "Как надо было" to see the arrows and the "ghost" players.
4. Click a player → 3D model, animations, radar → "Сгенерировать" (AI report).
5. **Статистика** → "Ожидаемое vs реальное"; **Спросить** → «Заслуженный ли результат?».
6. `Cmd + K` → type «месси» → open a goal in 3D. **Аналитика** page → goals vs xG.
7. **Заметки**: write a note → it appears in pgAdmin
   (`SELECT * FROM notes;`), edit it, delete it.
8. Stop Postgres.app → the site shows "База данных недоступна" instead of crashing.

## Limitations

- StatsBomb event data has player positions only at the moment of each action
  (and full positions only at shots). The replay **estimates** positions
  between events from average positions and the ball position.
- Advice is rule-based geometry, not a trained model; the AI text is written from those facts.
- `qwen2.5:3b` is small: texts are sometimes simple. A bigger model can be set in `OLLAMA_MODEL`.

Data © StatsBomb, used under the StatsBomb Open Data licence (non-commercial, with attribution).
