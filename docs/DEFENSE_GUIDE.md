# Шпаргалка к защите PitchLab

Команда: **Abay, Zakir** · Репозиторий: https://github.com/abai123123/football-ai

Защита идёт **на английском**. Ниже ответы на английском (их и говорить),
а пояснения для себя — на русском. Для каждого ответа указано, **где это в коде**,
чтобы быстро открыть файл, если попросят.

---

## 1. Кто что рассказывает (предложение, можно поменять)

Каждого могут спросить о **любой** части, поэтому прочитать нужно всю шпаргалку.

| Часть защиты | Время | Слайды | Кто |
|---|---|---|---|
| 1. Overview | 1 мин | 1–2 | **Abay** |
| 2. Architecture and technologies | 1,5 мин | 3–4 | **Zakir** |
| 3. Database design | 2 мин | 5–7 | **Abay** |
| 4. Backend–database interaction | 2 мин | 8–9 | **Zakir** |
| 5. Live demonstration | 1,5 мин | 10 + браузер | **Abay** (Zakir управляет pgAdmin) |
| 6. Results and challenges | 1 мин | 11–13 | **Zakir** |

Дословный текст выступления по ролям — в `SPEECH_SCRIPT.md` / `PitchLab_Speech.docx`; он же кратко в **заметках докладчика** в `PitchLab_Slides.pptx`.

---

## 2. Перед защитой (за 15 минут)

1. Открыть **Postgres.app**: сервер должен быть зелёным (Running).
2. Открыть **Ollama**: в строке меню появится иконка ламы.
3. В терминале запустить сайт:
   ```bash
   cd football-ai && .venv/bin/python app.py
   ```
4. Открыть http://localhost:5001: в шапке точки **БД** и **AI** должны быть зелёными.
5. Открыть **pgAdmin** → сервер **PitchLab (local)** → Databases → `football_db` → Query Tool → значок папки → файл `db/defense_queries.sql` (там все запросы для защиты). Для демо нужен первый:
   ```sql
   SELECT note_id, title, tag, created_at FROM notes ORDER BY note_id DESC;
   ```
6. Расставить окна: браузер и pgAdmin рядом.
7. Если нужна ссылка для преподавателя, запустить `./share.sh` и отправить напечатанный адрес.
8. Проверить, что тесты проходят: `.venv/bin/python -m pytest tests -q` → `30 passed`.

---

## 3. Сценарий живой демонстрации (1,5 минуты)

PDF требует записать данные, прочитать их обратно, показать изменение или удаление,
а также путь запроса целиком. Скриншоты не засчитываются.

| Время | Действие | Что сказать |
|---|---|---|
| 0:00 | Главная → «Разобрать финал» | "This is the World Cup final, all numbers come from PostgreSQL." |
| 0:10 | 3D-тактика → включить «Каналы атак», затем «▶ Повтор матча» | "Average positions are an AVG over the events table; the replay is rebuilt from events." |
| 0:25 | «Эпизоды и ошибки» → 80' Mbappé → «③ Как надо было» | "The attack starts with Messi losing the ball; red rings are mistakes, arrows show where to move." |
| 0:45 | Вкладка «Заметки» → написать заметку → «Сохранить» | "**Create**: POST /api/notes → INSERT INTO notes." |
| 0:55 | Обновить страницу (F5) → заметка на месте | "**Read**: it persists, it is in the database." |
| 1:00 | pgAdmin → F5 по запросу → новая строка | "Same row in pgAdmin." |
| 1:10 | «Изменить» → сохранить, потом «Удалить» → F5 в pgAdmin | "**Update** and **Delete** — the row is gone." |
| 1:25 | (по желанию) Postgres.app → Stop → обновить сайт | "If the database is down the API returns 503 and the page shows a message — no crash." |

После демонстрации **снова запустите Postgres.app**.

---

## 4. Путь одного запроса от начала до конца (обязательно знать всем)

> user action → frontend → API request → backend → database query → database response → backend processing → frontend

"When the user clicks **Save** on a note:
1. `static/js/notes.js` — the form handler calls `send("POST", "/notes", data)` from `static/js/api.js`, which uses `fetch` with JSON.
2. `app.py` — route `notes_create()` receives it; `note_payload()` validates title length, tag and that the note is linked to a match.
3. `db.py` — `execute()` runs `INSERT INTO notes (...) VALUES (%s, ...) RETURNING note_id` with parameters.
4. PostgreSQL checks the CHECK constraints and the foreign key to `matches`, then commits.
5. The backend reads the note back with team names and returns **201** with JSON (400 on a constraint error, 503 if the database is down).
6. The frontend shows a toast and reloads the list with `GET /api/notes?match_id=...`."

Схема этого пути: `docs/img/request-trace.png`, слайд 9.

---

## 5. Вопросы и ответы

### База данных

**Why did you choose PostgreSQL?**
"Our data is relational — matches, teams, players and events reference each other — so we need joins, foreign keys and CHECK constraints. PostgreSQL also has aggregate FILTER clauses and views for statistics, JSONB for event details that differ by type, and it is free and runs locally with Postgres.app."

**How many tables, and what are the main ones?**
"Twelve tables and one view. The core is `matches`, with foreign keys to `competitions` and twice to `teams`. `lineups` links matches and players. `events` stores 234 thousand actions. `freeze_frames` stores player positions at shots. `notes` and `ai_reports` are written by the app." → `db/schema.sql`

**How are matches and players related?**
"Many-to-many through `lineups`. Its primary key is (match_id, player_id), and both columns are foreign keys. It also stores minutes, position and cards." → `db/schema.sql`, таблица `lineups`

**Why does `matches` reference `teams` twice?**
"A match has a home team and an away team: `home_team_id` and `away_team_id` are both foreign keys to `teams`, and a CHECK constraint makes sure they are different."

**What primary keys do you use?**
"Natural ids from StatsBomb for teams, players and matches, a UUID for events, composite keys for link tables like `lineups` and `freeze_frames`, and SERIAL for our own data like `notes`."

**What constraints do you have?**
"Foreign keys everywhere; CHECK constraints: scores ≥ 0, xG between 0 and 1, shirt number 0–99, position 1–25, colour format, note tag in a list, non-empty title; UNIQUE on team name, (match_id, idx) for events and one AI report per subject."

**Is the database normalized?**
"Yes, third normal form. Each name is stored once, other tables use ids; many-to-many relations use link tables; derived statistics are not stored — the view `player_match_stats` computes them from `events`."

**What is `ON DELETE CASCADE` used for?**
"For data owned by a match: deleting a match deletes its lineups, events, formations, freeze frames and notes. We test this inside a rolled-back transaction." → `tests/test_database.py::test_cascade_delete_removes_dependent_rows`

**How do you keep data consistent during the import?**
"Each match is imported in one transaction — either all its rows or none. Re-importing first deletes the old rows of that match." → `scripts/import_statsbomb.py`, функция `import_match`

**How do you handle concurrent operations?**
"Every request uses its own connection from a pool, and it commits or rolls back. AI reports are saved with `INSERT ... ON CONFLICT DO UPDATE`, so two requests at the same time cannot create a duplicate." → `ai.py::save`

**Show the query that gets the top scorers.**
```sql
SELECT p.name, SUM(s.goals) AS goals, ROUND(SUM(s.xg), 2) AS xg
FROM player_match_stats s JOIN players p USING (player_id)
GROUP BY p.name ORDER BY goals DESC LIMIT 5;
```
Объяснить: «view считает голы из `events` через `COUNT(*) FILTER (WHERE type = 'Shot' AND outcome = 'Goal')`; серия пенальти (period 5) исключена».

**What is the view `player_match_stats`?**
"A view that groups `events` by match and player and counts passes, goals, xG, tackles and so on with FILTER clauses. We do not store these numbers, so they can never be out of date."

**What is JSONB used for?**
"Event details that depend on the event type: body part, pass height, cross, assist. They are optional, so a JSONB column is simpler than many nullable columns."

**Which indexes do you have and why?**
"On `events (match_id, type)` because almost every query filters events by match and type, on `events (player_id)` for player pages, and on `lineups (player_id)` and `notes (match_id)`, `notes (player_id)`."

### Бэкенд и API

**How does the backend connect to the database?**
"With the psycopg2 driver through a ThreadedConnectionPool of up to 10 connections. Settings come from `.env`. The `connection()` context manager commits on success and rolls back on any exception." → `db.py`

**Do you use an ORM?**
"No, we write SQL by hand and pass values as parameters. That keeps every query visible and prevents SQL injection."

**Which endpoint handles creating a note / showing 3D tactics?**
"`POST /api/notes` → `notes_create()` in `app.py`; 3D tactics → `GET /api/matches/<id>/tactics` → `analysis.tactics()`."

**What happens after a user submits the note form?** → раздел 4 выше.

**How do user requests become CRUD operations?**
"Create — `POST /api/notes` → INSERT; Read — `GET /api/notes` → SELECT with JOINs; Update — `PUT /api/notes/<id>` → UPDATE; Delete — `DELETE /api/notes/<id>` → DELETE." → `app.py`, раздел «notes (CRUD)»

**How do you validate input?**
"Twice. In Python, `note_payload()` checks the JSON type, title length 1–120, body up to 4000, allowed tags and that the note is linked to a match, player or episode. In the database, CHECK constraints and foreign keys check again."

**What happens if a query fails?**
"The transaction is rolled back, nothing is half-written, and the API returns 400 with a message, for example 'Матч, игрок или эпизод не найден' on a foreign-key error."

**What happens if the database connection fails?**
"psycopg2 raises OperationalError; our error handler in `app.py` (`db_unavailable`) returns HTTP 503 'База данных недоступна', the pool is reset, and the page shows a message instead of crashing. When PostgreSQL is back, the next request works." → тест `test_database_down_returns_503`

**How do you block unauthorized data access?**
"Честный ответ: the application is a single-user local tool, so there is no login. It listens only on localhost; the database user is local with no remote access, and the credentials are in `.env`, not in Git. All queries are parameterized, so input cannot change the SQL. For a multi-user version we would add accounts with hashed passwords and roles, and check the owner of each note on update and delete — that is our next step."

**How do you prevent SQL injection?**
"Every query uses `%s` parameters; psycopg2 sends values separately from the SQL text. We have a test that saves a note titled `'); DROP TABLE notes; --` — it is stored as plain text."

**What does the AI do and is it safe?**
"Ollama runs a small local model. The backend prepares numbers from SQL and sends them in a prompt; the model only writes text — it cannot run SQL. Answers are streamed and saved in `ai_reports`. If the model does not answer within 30 seconds, we show a rule-based report built from the same data."

### Фронтенд и связь

**How do the frontend and backend communicate?**
"Over HTTP with JSON. The frontend calls `fetch('/api/...')` in `static/js/api.js`; AI texts are streamed as plain text and read with a ReadableStream."

**How is the 3D built?**
"With Three.js. `stage.js` builds the stadium and pitch; players are built from simple shapes with joints in `figures.js`; coordinates come from the database: StatsBomb x 0–120, y 0–80 become 3D x and z."

**Where do the average positions come from?**
"`SELECT player_id, AVG(x), AVG(y) FROM events WHERE match_id = ... GROUP BY player_id` — in `analysis.tactics()`."

**How do you decide what a player should have done?**
"Rules on the freeze frame — the positions of all players at the shot: was a pass to a teammate a better chance (angle, distance, defenders in the way), how far the nearest defender was, whether the goalkeeper stood on the line between ball and goal, which attackers were unmarked." → `analysis.analyse_frame()`

**How are the win probabilities computed?**
"Each shot is a separate chance with probability equal to its xG. We compute the exact distribution of goals for each team by convolution and add up the probabilities of win, draw and loss." → `insights._dist_from_shots`, `insights._outcome`

### Развёртывание и настройка

**How do you configure and deploy it?**
"Install PostgreSQL and Ollama, create `football_db`, run `db/schema.sql`, install `requirements.txt` into a virtual environment, copy `.env.example` to `.env`, run the import script, then `python app.py`. For a public demo link we use `share.sh` with a Cloudflare tunnel; debug mode is always off there."

**Where are the passwords?**
"Only in `.env`, which is in `.gitignore`. The repository contains `.env.example` without secrets."

**How did you test it?**
"30 automated pytest tests against the real database: data counts, constraints, cascade, all endpoints, notes CRUD, validation, SQL injection, database down → 503, AI down → fallback. All pass. Plus manual tests in the browser." → `docs/TEST_RESULTS.md`

### Итоги

**What was the hardest problem?**
Выберите одну историю и расскажите её:
- "Top scorers had too many goals — penalty shoot-outs were counted; we excluded period 5 in the view, now Mbappé has 8 and Messi 7, like in reality."
- "Players jumped in the 3D replay; we limited their speed to a sprint in game time and smoothed the targets."
- "The first AI version generated SQL and could produce DELETE without WHERE; we blocked it and later made the AI read-only."

**What are the limitations?**
"Event data has player positions only at actions, so the replay estimates positions between events; there are no user accounts yet; the local AI model is small."

**What would you do next?**
"User accounts and roles, more tournaments (Euro 2024 already works with the importer), 360° tracking data, and deployment to a server."

---

## 6. Где что лежит

| Если спросят про… | Открыть |
|---|---|
| таблицы, ключи, ограничения | `db/schema.sql` |
| подключение к БД, commit/rollback | `db.py` |
| эндпоинты, валидацию, ошибки 400/404/503 | `app.py` |
| SQL для тактики, эпизодов, игроков | `analysis.py` |
| вероятности, зоны, каналы атак | `insights.py` |
| AI, кэш, запасной вариант без AI | `ai.py` |
| импорт данных | `scripts/import_statsbomb.py` |
| запросы с фронтенда | `static/js/api.js` |
| 3D | `static/js/stage.js`, `figures.js`, `tactics3d.js`, `episode3d.js` |
| тесты и их результаты | `tests/`, `docs/TEST_RESULTS.md` |
| ER-диаграмма, архитектура | `docs/img/`, `docs/TECHNICAL.md` |
