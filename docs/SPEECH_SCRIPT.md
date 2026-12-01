# PitchLab — speech script for the defense

**Abay, Zakir** · https://github.com/abai123123/football-ai · 10 minutes · in English

Дословный текст выступления. Говорить **английский** текст; русский — перевод для понимания. *DO* — действие на экране (не произносится). Номер — слайд.

| Part | Time | Speaker |
|---|---|---|
| Part 1 · Overview | 1 min | Abay |
| Part 2 · Architecture and technologies | 1.5 min | Zakir |
| Part 3 · Database design | 2 min | Abay |
| Part 4 · Backend–database interaction | 2 min | Zakir |
| Part 5 · Live demonstration | 1.5 min | Abay (Zakir — pgAdmin) |
| Part 6 · Results and challenges | 1 min | Zakir |

## Before you start — who opens what

| Who | What to open | Что это |
|---|---|---|
| **Abay** | Laptop connected to the projector. PowerPoint: PitchLab_Slides.pptx in slideshow mode (Play → From Beginning). | Ноутбук подключён к проектору. PowerPoint: PitchLab_Slides.pptx в режиме показа. |
| **Abay** | Postgres.app running; Ollama running; Terminal: `cd ~/Documents/PitchLab/football-ai && .venv/bin/python app.py`. | Запущены Postgres.app и Ollama; в Терминале запущен сайт. |
| **Abay** | Browser tab 1: http://localhost:5001/#/match/3869685 (the final), already loaded. Status dots БД and AI are green. | Вкладка браузера с финалом открыта заранее, точки БД и AI зелёные. |
| **Zakir** | pgAdmin: Servers → football_db → Query Tool with `SELECT note_id, title, tag, created_at FROM notes ORDER BY note_id DESC;` typed in (not run yet). | pgAdmin: Query Tool на football_db с готовым запросом к notes. |
| **Zakir** | Second screen or Zakir's laptop: GitHub repository and the code (VS Code) open — for questions like «show the query». | На втором экране или у Zakir: открыты GitHub и код в VS Code — для вопросов «покажите запрос». |

## Part 1 · Overview — 1 min — Abay

🖥 **Screen:** Abay presses → for slides 1–2.

**Abay** · slide 1  
Good afternoon. We are Abay and Zakir, and our project is PitchLab — a web application for 3D football analytics on real match data.  
_— Добрый день. Мы Abay и Zakir, наш проект — PitchLab, веб-приложение для 3D-аналитики футбола на реальных данных._

**Abay** · slide 1  
It stores all 64 matches of the 2022 World Cup — more than two hundred thirty thousand events — in PostgreSQL, and all 30 of our automated tests pass.  
_— Оно хранит все 64 матча ЧМ-2022 — больше 230 тысяч событий — в PostgreSQL, и все 30 автотестов проходят._

**Abay** · slide 2  
The problem: a football match has thousands of actions, but fans and students usually see only the score. Free event data exists, but it is raw JSON that is hard to explore.  
_— Проблема: в матче тысячи действий, но люди видят только счёт. Бесплатные данные есть, но это сырой JSON, в котором трудно разобраться._

**Abay** · slide 2  
Our users are football students, amateur coaches and fans. The main features are 3D tactics and match replay, analysis of goals and mistakes with advice for every player, expected goals versus real results, AI reports, and analyst notes.  
_— Пользователи — студенты, тренеры-любители и болельщики. Главное: 3D-тактика и повтор, разбор голов и ошибок с советом каждому игроку, xG против реальных голов, AI-отчёты и заметки._

**Abay** · slide 2  
The value is that everything is explainable: every number on the screen comes from a SQL query on real data. Zakir will now explain the architecture.  
_— Ценность в том, что всё объяснимо: каждая цифра на экране — результат SQL-запроса. Сейчас Zakir расскажет об архитектуре._


## Part 2 · Architecture and technologies — 1.5 min — Zakir

🖥 **Screen:** Zakir takes the clicker (or says «next slide») for slides 3–4.

**Zakir** · slide 3  
Thank you. Our system has three layers. The frontend is a single-page application in the browser. It talks to our Flask backend through a REST API using HTTP and JSON.  
_— Спасибо. У системы три слоя. Фронтенд — одностраничное приложение в браузере. Он общается с бэкендом на Flask через REST API по HTTP и JSON._

**Zakir** · slide 3  
The backend validates the input, runs SQL through the psycopg2 driver and does the analysis in Python. PostgreSQL stores all the data.  
_— Бэкенд проверяет входные данные, выполняет SQL через драйвер psycopg2 и считает аналитику на Python. Все данные хранятся в PostgreSQL._

**Zakir** · slide 3  
A separate import script downloads open data from StatsBomb and inserts it into the database. A local AI model, Ollama, only receives numbers prepared by the backend and writes text reports.  
_— Отдельный скрипт импорта скачивает открытые данные StatsBomb и записывает их в базу. Локальная AI-модель Ollama получает только подготовленные бэкендом цифры и пишет текстовые отчёты._

**Zakir** · slide 4  
The languages are Python on the server, JavaScript in the browser and SQL in the database. We use Flask, psycopg2, Three.js for 3D, and pytest for testing.  
_— Языки: Python на сервере, JavaScript в браузере и SQL в базе. Используем Flask, psycopg2, Three.js для 3D и pytest для тестов._

**Zakir** · slide 4  
Each module has one job: app.py has the routes and error handling, db.py manages connections, analysis.py and insights.py do the analytics, and ai.py works with the language model. Now Abay will present the database.  
_— У каждого модуля одна задача: app.py — маршруты и ошибки, db.py — подключения, analysis.py и insights.py — аналитика, ai.py — языковая модель. Сейчас Abay расскажет о базе данных._


## Part 3 · Database design — 2 min — Abay

🖥 **Screen:** Abay switches slides 5–7.

**Abay** · slide 5  
We chose PostgreSQL because our data is strongly relational: a match has two teams, players and thousands of events. We need foreign keys and CHECK constraints to keep it consistent.  
_— Мы выбрали PostgreSQL, потому что данные сильно связаны: у матча две команды, игроки и тысячи событий. Нужны внешние ключи и CHECK-ограничения для целостности._

**Abay** · slide 5  
PostgreSQL also gives us aggregate FILTER clauses and views for statistics, and JSONB for event details that differ by type. It is free and runs locally.  
_— Ещё PostgreSQL даёт FILTER в агрегатах и представления для статистики, а JSONB — для деталей событий разного типа. Он бесплатный и работает локально._

**Abay** · slide 6  
Here is our ER diagram: twelve tables and one view. In the center is matches. It has a foreign key to competitions and two foreign keys to teams — the home team and the away team.  
_— Это ER-диаграмма: 12 таблиц и одно представление. В центре matches: внешний ключ на competitions и два внешних ключа на teams — хозяева и гости._

**Abay** · slide 6  
Lineups is the many-to-many link between matches and players, with a composite primary key. Events belong to a match, a team and a player. Freeze frames store the positions of all players at each shot. Notes and AI reports are written by the application.  
_— Lineups — связь многие-ко-многим между матчами и игроками с составным первичным ключом. События принадлежат матчу, команде и игроку. Freeze_frames хранят позиции всех игроков в момент удара. Notes и ai_reports пишет приложение._

**Abay** · slide 7  
The database itself refuses bad data. We have primary keys on every table, foreign keys with ON DELETE CASCADE for data owned by a match, and CHECK constraints: scores cannot be negative, xG is between zero and one, a note title cannot be empty.  
_— База сама отклоняет плохие данные: первичные ключи везде, внешние ключи с каскадным удалением, CHECK: счёт не отрицательный, xG от 0 до 1, заголовок заметки не пустой._

**Abay** · slide 7  
The schema is in third normal form: every name is stored once, and statistics are not stored but computed by a view. Each match is imported in one transaction, so we never get half a match. Zakir will show how the backend works with the database.  
_— Схема в третьей нормальной форме: имена хранятся один раз, статистика не хранится, а считается представлением. Каждый матч импортируется одной транзакцией, полматча не бывает. Zakir покажет, как бэкенд работает с базой._


## Part 4 · Backend–database interaction — 2 min — Zakir

🖥 **Screen:** Zakir switches slides 8–9.

**Zakir** · slide 8  
The backend connects with the psycopg2 driver through a connection pool. We do not use an ORM: we write SQL by hand and always pass values as parameters. That prevents SQL injection — we even have a test for it.  
_— Бэкенд подключается через драйвер psycopg2 и пул соединений. ORM не используем: SQL пишем сами и всегда передаём значения параметрами. Это защищает от SQL-инъекций — есть даже тест на это._

**Zakir** · slide 8  
Every request takes its own connection. If everything is fine, we commit; if there is any error, we roll back. The table shows how user actions become CRUD operations: create, read, update and delete a note.  
_— Каждый запрос берёт своё соединение. Всё хорошо — commit, любая ошибка — rollback. Таблица показывает, как действия пользователя становятся операциями CRUD над заметками._

**Zakir** · slide 9  
Here is one request from start to end. The user clicks Save. The frontend sends a POST request to /api/notes. Flask validates the data in note_payload. Then it runs INSERT INTO notes with RETURNING note_id.  
_— Один запрос от начала до конца. Пользователь нажимает «Сохранить». Фронтенд отправляет POST на /api/notes. Flask проверяет данные в note_payload и выполняет INSERT INTO notes … RETURNING note_id._

**Zakir** · slide 9  
PostgreSQL checks the constraints and commits. The backend returns 201 with the new note as JSON, and the page reloads the list — the row is also visible in pgAdmin.  
_— PostgreSQL проверяет ограничения и делает commit. Бэкенд возвращает 201 с заметкой в JSON, страница обновляет список — строка видна и в pgAdmin._

**Zakir** · slide 9  
Errors: invalid input or a constraint violation gives 400, an unknown id gives 404, and if the database is down every endpoint returns 503 and the page shows a message instead of crashing. If the AI does not answer, we show a report built from the same data. Abay will now show the live demo.  
_— Ошибки: неверные данные — 400, неизвестный id — 404, база недоступна — 503 и сообщение вместо падения. Если AI не отвечает, показываем отчёт по тем же данным. Сейчас Abay покажет демонстрацию._


## Part 5 · Live demonstration — 1.5 min — Abay (Zakir — pgAdmin)

🖥 **Screen:** Abay: Cmd+Tab to the browser and drives the site. Zakir: Cmd+Tab to pgAdmin on cue and presses F5 / Execute. At the end Abay returns to PowerPoint (Cmd+Tab) on slide 11.

> 🖱 **DO (slide 10):** ABAY: Cmd+Tab to the browser — the final Argentina 3:3 France is already open on the «3D-тактика» tab.  
> _Abay переключается в браузер, финал уже открыт._

**Abay** · slide 10  
This is the World Cup final, Argentina against France. These are the real average positions of the players — an AVG over the events table. Now the replay, rebuilt from the events.  
_— Это финал ЧМ, Аргентина — Франция. Это реальные средние позиции игроков — AVG по таблице событий. Теперь повтор, восстановленный по событиям._

> 🖱 **DO (slide 10):** ABAY: switch on «Каналы атак», then «▶ Повтор матча» for ~5 seconds; then the tab «Эпизоды и ошибки» → click «80' Kylian Mbappé» → button «③ Как надо было».  
> _Abay включает «Каналы атак», повтор на 5 секунд, потом «Эпизоды» → 80' Мбаппе → «Как надо было»._

**Abay** · slide 10  
This is Mbappé's second goal. The attack starts when Messi loses the ball. Red rings are mistakes, and the arrows show where defenders should have moved.  
_— Это второй гол Мбаппе. Атака начинается с потери мяча Месси. Красные кольца — ошибки, стрелки — куда должны были сместиться защитники._

> 🖱 **DO (slide 10):** ABAY: tab «📝 Заметки» → title «Weak left side», tag «❌ Ошибка» → «Сохранить»; then F5 (reload) — the note is still there.  
> _Abay: вкладка «Заметки» → заголовок, метка «Ошибка» → «Сохранить», затем F5._

> 🖱 **DO (slide 10):** ZAKIR: Cmd+Tab to pgAdmin → Execute (F5) the prepared SELECT.  
> _Zakir переключается в pgAdmin и выполняет запрос._

**Abay** · slide 10  
Now the CRUD part. I create a note — that is an INSERT. I reload the page, and the note is still there, because it is stored in the database.  
_— Теперь CRUD. Создаю заметку — это INSERT. Обновляю страницу — заметка на месте, потому что она в базе._

**Zakir** · slide 10  
In pgAdmin I run SELECT from notes — here is the same row.  
_— В pgAdmin выполняю SELECT из notes — вот та же строка._

> 🖱 **DO (slide 10):** ABAY: Cmd+Tab back to the browser → «Изменить» → change the text → «Сохранить»; then «Удалить» → «Точно удалить?». ZAKIR: Execute in pgAdmin after each step.  
> _Abay изменяет и удаляет заметку (два клика «Удалить»), Zakir после каждого шага выполняет запрос в pgAdmin._

**Abay** · slide 10  
I update the note — that is an UPDATE — and now I delete it.  
_— Изменяю заметку — это UPDATE — и удаляю._

**Zakir** · slide 10  
And in pgAdmin the row is gone.  
_— А в pgAdmin строки больше нет._

> 🖱 **DO (slide 11):** ABAY: Cmd+Tab back to PowerPoint, press → to slide 11 and give the clicker to Zakir.  
> _Abay возвращается в PowerPoint на слайд 11 и передаёт кликер Zakir._


## Part 6 · Results and challenges — 1 min — Zakir

🖥 **Screen:** Zakir switches slides 11–13 and stays on slide 13 for questions.

**Zakir** · slide 11  
What the data shows: green is real goals, gold is expected goals. Mbappé scored almost four goals more than his chances were worth. In the final, by shot quality, Argentina had a forty-nine percent chance to win.  
_— Что показывают данные: зелёное — реальные голы, золотое — ожидаемые. Мбаппе забил почти на 4 гола больше ожидаемого. В финале по качеству ударов у Аргентины было 49% на победу._

**Zakir** · slide 12  
Everything we planned works and is tested: 30 out of 30 tests pass, the API answers in under a tenth of a second, and the 3D runs at sixty frames per second.  
_— Всё запланированное работает и протестировано: 30 из 30 тестов, API отвечает быстрее 0,1 секунды, 3D — 60 кадров в секунду._

**Zakir** · slide 12  
Our main problems: penalty shoot-outs were counted as goals, so the view now excludes them — Mbappé has eight and Messi seven, as in reality. Players jumped in the replay, so we limited their speed. And debug mode would be unsafe on a public link, so it is off by default.  
_— Главные проблемы: серия пенальти считалась голами — теперь представление её исключает, и у Мбаппе 8, у Месси 7, как в жизни. Игроки дёргались в повторе — ограничили скорость. Режим отладки опасен на публичной ссылке — по умолчанию выключен._

**Zakir** · slide 12  
Limitations: event data has player positions only at actions, there are no user accounts yet, and the AI model is small. Next we want login and roles, more tournaments, and deployment to a server.  
_— Ограничения: позиции игроков есть только в моменты действий, нет учётных записей, модель AI маленькая. Дальше — вход и роли, больше турниров и сервер._

**Zakir** · slide 13  
Thank you for your attention. The code is on GitHub, and we are ready for your questions.  
_— Спасибо за внимание. Код на GitHub, мы готовы ответить на вопросы._


## Tips

- Before the defense: Postgres.app (Running), Ollama, `.venv/bin/python app.py`, browser on http://localhost:5001, pgAdmin with `SELECT * FROM notes ORDER BY note_id DESC;` ready.
- Do not read from the paper — say it in your own words; the Russian lines are only to understand the meaning.
- If a question is about the other person's part, answer it yourself: each student is graded individually.
- If something breaks in the demo, say what should happen and why — then move on.
