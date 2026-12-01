"""Speech script for the 10-minute defense: who says what, word for word.

    .venv/bin/python scripts/build_speech.py   -> docs/SPEECH_SCRIPT.md and docs/PitchLab_Speech.docx
Each line: (speaker, slide, English text to say, Russian translation for understanding).
Speaker "DO" = an action on screen (not spoken).
"""
import os

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Cm, Pt, RGBColor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REPO = "https://github.com/abai123123/football-ai"

PARTS = [
    ("Part 1 · Overview", "1 min", "Abay", [
        ("Abay", "1", "Good afternoon. We are Abay and Zakir, and our project is PitchLab — a web application for 3D football analytics on real match data.",
         "Добрый день. Мы Abay и Zakir, наш проект — PitchLab, веб-приложение для 3D-аналитики футбола на реальных данных."),
        ("Abay", "1", "It stores all 64 matches of the 2022 World Cup — more than two hundred thirty thousand events — in PostgreSQL, and all 30 of our automated tests pass.",
         "Оно хранит все 64 матча ЧМ-2022 — больше 230 тысяч событий — в PostgreSQL, и все 30 автотестов проходят."),
        ("Abay", "2", "The problem: a football match has thousands of actions, but fans and students usually see only the score. Free event data exists, but it is raw JSON that is hard to explore.",
         "Проблема: в матче тысячи действий, но люди видят только счёт. Бесплатные данные есть, но это сырой JSON, в котором трудно разобраться."),
        ("Abay", "2", "Our users are football students, amateur coaches and fans. The main features are 3D tactics and match replay, analysis of goals and mistakes with advice for every player, expected goals versus real results, AI reports, and analyst notes.",
         "Пользователи — студенты, тренеры-любители и болельщики. Главное: 3D-тактика и повтор, разбор голов и ошибок с советом каждому игроку, xG против реальных голов, AI-отчёты и заметки."),
        ("Abay", "2", "The value is that everything is explainable: every number on the screen comes from a SQL query on real data. Zakir will now explain the architecture.",
         "Ценность в том, что всё объяснимо: каждая цифра на экране — результат SQL-запроса. Сейчас Zakir расскажет об архитектуре."),
    ]),
    ("Part 2 · Architecture and technologies", "1.5 min", "Zakir", [
        ("Zakir", "3", "Thank you. Our system has three layers. The frontend is a single-page application in the browser. It talks to our Flask backend through a REST API using HTTP and JSON.",
         "Спасибо. У системы три слоя. Фронтенд — одностраничное приложение в браузере. Он общается с бэкендом на Flask через REST API по HTTP и JSON."),
        ("Zakir", "3", "The backend validates the input, runs SQL through the psycopg2 driver and does the analysis in Python. PostgreSQL stores all the data.",
         "Бэкенд проверяет входные данные, выполняет SQL через драйвер psycopg2 и считает аналитику на Python. Все данные хранятся в PostgreSQL."),
        ("Zakir", "3", "A separate import script downloads open data from StatsBomb and inserts it into the database. A local AI model, Ollama, only receives numbers prepared by the backend and writes text reports.",
         "Отдельный скрипт импорта скачивает открытые данные StatsBomb и записывает их в базу. Локальная AI-модель Ollama получает только подготовленные бэкендом цифры и пишет текстовые отчёты."),
        ("Zakir", "4", "The languages are Python on the server, JavaScript in the browser and SQL in the database. We use Flask, psycopg2, Three.js for 3D, and pytest for testing.",
         "Языки: Python на сервере, JavaScript в браузере и SQL в базе. Используем Flask, psycopg2, Three.js для 3D и pytest для тестов."),
        ("Zakir", "4", "Each module has one job: app.py has the routes and error handling, db.py manages connections, analysis.py and insights.py do the analytics, and ai.py works with the language model. Now Abay will present the database.",
         "У каждого модуля одна задача: app.py — маршруты и ошибки, db.py — подключения, analysis.py и insights.py — аналитика, ai.py — языковая модель. Сейчас Abay расскажет о базе данных."),
    ]),
    ("Part 3 · Database design", "2 min", "Abay", [
        ("Abay", "5", "We chose PostgreSQL because our data is strongly relational: a match has two teams, players and thousands of events. We need foreign keys and CHECK constraints to keep it consistent.",
         "Мы выбрали PostgreSQL, потому что данные сильно связаны: у матча две команды, игроки и тысячи событий. Нужны внешние ключи и CHECK-ограничения для целостности."),
        ("Abay", "5", "PostgreSQL also gives us aggregate FILTER clauses and views for statistics, and JSONB for event details that differ by type. It is free and runs locally.",
         "Ещё PostgreSQL даёт FILTER в агрегатах и представления для статистики, а JSONB — для деталей событий разного типа. Он бесплатный и работает локально."),
        ("Abay", "6", "Here is our ER diagram: twelve tables and one view. In the center is matches. It has a foreign key to competitions and two foreign keys to teams — the home team and the away team.",
         "Это ER-диаграмма: 12 таблиц и одно представление. В центре matches: внешний ключ на competitions и два внешних ключа на teams — хозяева и гости."),
        ("Abay", "6", "Lineups is the many-to-many link between matches and players, with a composite primary key. Events belong to a match, a team and a player. Freeze frames store the positions of all players at each shot. Notes and AI reports are written by the application.",
         "Lineups — связь многие-ко-многим между матчами и игроками с составным первичным ключом. События принадлежат матчу, команде и игроку. Freeze_frames хранят позиции всех игроков в момент удара. Notes и ai_reports пишет приложение."),
        ("Abay", "7", "The database itself refuses bad data. We have primary keys on every table, foreign keys with ON DELETE CASCADE for data owned by a match, and CHECK constraints: scores cannot be negative, xG is between zero and one, a note title cannot be empty.",
         "База сама отклоняет плохие данные: первичные ключи везде, внешние ключи с каскадным удалением, CHECK: счёт не отрицательный, xG от 0 до 1, заголовок заметки не пустой."),
        ("Abay", "7", "The schema is in third normal form: every name is stored once, and statistics are not stored but computed by a view. Each match is imported in one transaction, so we never get half a match. Zakir will show how the backend works with the database.",
         "Схема в третьей нормальной форме: имена хранятся один раз, статистика не хранится, а считается представлением. Каждый матч импортируется одной транзакцией, полматча не бывает. Zakir покажет, как бэкенд работает с базой."),
    ]),
    ("Part 4 · Backend–database interaction", "2 min", "Zakir", [
        ("Zakir", "8", "The backend connects with the psycopg2 driver through a connection pool. We do not use an ORM: we write SQL by hand and always pass values as parameters. That prevents SQL injection — we even have a test for it.",
         "Бэкенд подключается через драйвер psycopg2 и пул соединений. ORM не используем: SQL пишем сами и всегда передаём значения параметрами. Это защищает от SQL-инъекций — есть даже тест на это."),
        ("Zakir", "8", "Every request takes its own connection. If everything is fine, we commit; if there is any error, we roll back. The table shows how user actions become CRUD operations: create, read, update and delete a note.",
         "Каждый запрос берёт своё соединение. Всё хорошо — commit, любая ошибка — rollback. Таблица показывает, как действия пользователя становятся операциями CRUD над заметками."),
        ("Zakir", "9", "Here is one request from start to end. The user clicks Save. The frontend sends a POST request to /api/notes. Flask validates the data in note_payload. Then it runs INSERT INTO notes with RETURNING note_id.",
         "Один запрос от начала до конца. Пользователь нажимает «Сохранить». Фронтенд отправляет POST на /api/notes. Flask проверяет данные в note_payload и выполняет INSERT INTO notes … RETURNING note_id."),
        ("Zakir", "9", "PostgreSQL checks the constraints and commits. The backend returns 201 with the new note as JSON, and the page reloads the list — the row is also visible in pgAdmin.",
         "PostgreSQL проверяет ограничения и делает commit. Бэкенд возвращает 201 с заметкой в JSON, страница обновляет список — строка видна и в pgAdmin."),
        ("Zakir", "9", "Errors: invalid input or a constraint violation gives 400, an unknown id gives 404, and if the database is down every endpoint returns 503 and the page shows a message instead of crashing. If the AI does not answer, we show a report built from the same data. Abay will now show the live demo.",
         "Ошибки: неверные данные — 400, неизвестный id — 404, база недоступна — 503 и сообщение вместо падения. Если AI не отвечает, показываем отчёт по тем же данным. Сейчас Abay покажет демонстрацию."),
    ]),
    ("Part 5 · Live demonstration", "1.5 min", "Abay (Zakir — pgAdmin)", [
        ("DO", "10", "ABAY: Cmd+Tab to the browser — the final Argentina 3:3 France is already open on the «3D-тактика» tab.", "Abay переключается в браузер, финал уже открыт."),
        ("Abay", "10", "This is the World Cup final, Argentina against France. These are the real average positions of the players — an AVG over the events table. Now the replay, rebuilt from the events.",
         "Это финал ЧМ, Аргентина — Франция. Это реальные средние позиции игроков — AVG по таблице событий. Теперь повтор, восстановленный по событиям."),
        ("DO", "10", "ABAY: switch on «Каналы атак», then «▶ Повтор матча» for ~5 seconds; then the tab «Эпизоды и ошибки» → click «80' Kylian Mbappé» → button «③ Как надо было».", "Abay включает «Каналы атак», повтор на 5 секунд, потом «Эпизоды» → 80' Мбаппе → «Как надо было»."),
        ("Abay", "10", "This is Mbappé's second goal. The attack starts when Messi loses the ball. Red rings are mistakes, and the arrows show where defenders should have moved.",
         "Это второй гол Мбаппе. Атака начинается с потери мяча Месси. Красные кольца — ошибки, стрелки — куда должны были сместиться защитники."),
        ("DO", "10", "ABAY: tab «📝 Заметки» → title «Weak left side», tag «❌ Ошибка» → «Сохранить»; then F5 (reload) — the note is still there.", "Abay: вкладка «Заметки» → заголовок, метка «Ошибка» → «Сохранить», затем F5."),
        ("DO", "10", "ZAKIR: Cmd+Tab to pgAdmin → Execute (F5) the prepared SELECT.", "Zakir переключается в pgAdmin и выполняет запрос."),
        ("Abay", "10", "Now the CRUD part. I create a note — that is an INSERT. I reload the page, and the note is still there, because it is stored in the database.",
         "Теперь CRUD. Создаю заметку — это INSERT. Обновляю страницу — заметка на месте, потому что она в базе."),
        ("Zakir", "10", "In pgAdmin I run SELECT from notes — here is the same row.",
         "В pgAdmin выполняю SELECT из notes — вот та же строка."),
        ("DO", "10", "ABAY: Cmd+Tab back to the browser → «Изменить» → change the text → «Сохранить»; then «Удалить» → «Точно удалить?». ZAKIR: Execute in pgAdmin after each step.", "Abay изменяет и удаляет заметку (два клика «Удалить»), Zakir после каждого шага выполняет запрос в pgAdmin."),
        ("Abay", "10", "I update the note — that is an UPDATE — and now I delete it.", "Изменяю заметку — это UPDATE — и удаляю."),
        ("Zakir", "10", "And in pgAdmin the row is gone.", "А в pgAdmin строки больше нет."),
        ("DO", "11", "ABAY: Cmd+Tab back to PowerPoint, press → to slide 11 and give the clicker to Zakir.", "Abay возвращается в PowerPoint на слайд 11 и передаёт кликер Zakir."),
    ]),
    ("Part 6 · Results and challenges", "1 min", "Zakir", [
        ("Zakir", "11", "What the data shows: green is real goals, gold is expected goals. Mbappé scored almost four goals more than his chances were worth. In the final, by shot quality, Argentina had a forty-nine percent chance to win.",
         "Что показывают данные: зелёное — реальные голы, золотое — ожидаемые. Мбаппе забил почти на 4 гола больше ожидаемого. В финале по качеству ударов у Аргентины было 49% на победу."),
        ("Zakir", "12", "Everything we planned works and is tested: 30 out of 30 tests pass, the API answers in under a tenth of a second, and the 3D runs at sixty frames per second.",
         "Всё запланированное работает и протестировано: 30 из 30 тестов, API отвечает быстрее 0,1 секунды, 3D — 60 кадров в секунду."),
        ("Zakir", "12", "Our main problems: penalty shoot-outs were counted as goals, so the view now excludes them — Mbappé has eight and Messi seven, as in reality. Players jumped in the replay, so we limited their speed. And debug mode would be unsafe on a public link, so it is off by default.",
         "Главные проблемы: серия пенальти считалась голами — теперь представление её исключает, и у Мбаппе 8, у Месси 7, как в жизни. Игроки дёргались в повторе — ограничили скорость. Режим отладки опасен на публичной ссылке — по умолчанию выключен."),
        ("Zakir", "12", "Limitations: event data has player positions only at actions, there are no user accounts yet, and the AI model is small. Next we want login and roles, more tournaments, and deployment to a server.",
         "Ограничения: позиции игроков есть только в моменты действий, нет учётных записей, модель AI маленькая. Дальше — вход и роли, больше турниров и сервер."),
        ("Zakir", "13", "Thank you for your attention. The code is on GitHub, and we are ready for your questions.",
         "Спасибо за внимание. Код на GitHub, мы готовы ответить на вопросы."),
    ]),
]

SETUP = [
    ("Abay", "Laptop connected to the projector. PowerPoint: PitchLab_Slides.pptx in slideshow mode (Play → From Beginning).",
     "Ноутбук подключён к проектору. PowerPoint: PitchLab_Slides.pptx в режиме показа."),
    ("Abay", "Postgres.app running; Ollama running; Terminal: `cd ~/Documents/PitchLab/football-ai && .venv/bin/python app.py`.",
     "Запущены Postgres.app и Ollama; в Терминале запущен сайт."),
    ("Abay", "Browser tab 1: http://localhost:5001/#/match/3869685 (the final), already loaded. Status dots БД and AI are green.",
     "Вкладка браузера с финалом открыта заранее, точки БД и AI зелёные."),
    ("Zakir", "pgAdmin: Servers → football_db → Query Tool with `SELECT note_id, title, tag, created_at FROM notes ORDER BY note_id DESC;` typed in (not run yet).",
     "pgAdmin: Query Tool на football_db с готовым запросом к notes."),
    ("Zakir", "Second screen or Zakir's laptop: GitHub repository and the code (VS Code) open — for questions like «show the query».",
     "На втором экране или у Zakir: открыты GitHub и код в VS Code — для вопросов «покажите запрос»."),
]

SCREEN = {
    "Part 1 · Overview": "Abay presses → for slides 1–2.",
    "Part 2 · Architecture and technologies": "Zakir takes the clicker (or says «next slide») for slides 3–4.",
    "Part 3 · Database design": "Abay switches slides 5–7.",
    "Part 4 · Backend–database interaction": "Zakir switches slides 8–9.",
    "Part 5 · Live demonstration": "Abay: Cmd+Tab to the browser and drives the site. Zakir: Cmd+Tab to pgAdmin on cue and presses F5 / Execute. At the end Abay returns to PowerPoint (Cmd+Tab) on slide 11.",
    "Part 6 · Results and challenges": "Zakir switches slides 11–13 and stays on slide 13 for questions.",
}

TIPS = [
    "Before the defense: Postgres.app (Running), Ollama, `.venv/bin/python app.py`, browser on http://localhost:5001, pgAdmin with `SELECT * FROM notes ORDER BY note_id DESC;` ready.",
    "Do not read from the paper — say it in your own words; the Russian lines are only to understand the meaning.",
    "If a question is about the other person's part, answer it yourself: each student is graded individually.",
    "If something breaks in the demo, say what should happen and why — then move on.",
]


def build_md():
    out = [f"# PitchLab — speech script for the defense\n",
           f"**Abay, Zakir** · {REPO} · 10 minutes · in English\n",
           "Дословный текст выступления. Говорить **английский** текст; русский — перевод для понимания. "
           "*DO* — действие на экране (не произносится). Номер — слайд.\n",
           "| Part | Time | Speaker |\n|---|---|---|"]
    out += [f"| {t} | {tm} | {sp} |" for t, tm, sp, _ in PARTS]
    out.append("\n## Before you start — who opens what\n")
    out.append("| Who | What to open | Что это |\n|---|---|---|")
    out += [f"| **{w}** | {en} | {ru} |" for w, en, ru in SETUP]
    for title, tm, sp, lines in PARTS:
        out.append(f"\n## {title} — {tm} — {sp}\n")
        out.append(f"🖥 **Screen:** {SCREEN[title]}\n")
        for who, slide, en, ru in lines:
            if who == "DO":
                out.append(f"> 🖱 **DO (slide {slide}):** {en}  \n> _{ru}_\n")
            else:
                out.append(f"**{who}** · slide {slide}  \n{en}  \n_— {ru}_\n")
    out.append("\n## Tips\n")
    out += [f"- {t}" for t in TIPS]
    with open(os.path.join(ROOT, "docs", "SPEECH_SCRIPT.md"), "w", encoding="utf-8") as f:
        f.write("\n".join(out) + "\n")


def build_docx():
    doc = Document()
    sec = doc.sections[0]
    sec.page_width, sec.page_height = Cm(21), Cm(29.7)
    sec.left_margin = sec.right_margin = Cm(2)
    sec.top_margin = sec.bottom_margin = Cm(1.8)
    st = doc.styles["Normal"]
    st.font.name, st.font.size = "Arial", Pt(11)
    colors = {"Abay": RGBColor(0x0F, 0x76, 0x6E), "Zakir": RGBColor(0xB4, 0x53, 0x09)}
    h = doc.add_paragraph()
    r = h.add_run("PitchLab — speech script")
    r.bold, r.font.size, r.font.color.rgb = True, Pt(22), RGBColor(0x0F, 0x2A, 0x4A)
    p = doc.add_paragraph()
    p.add_run(f"Abay, Zakir · {REPO} · 10 minutes · in English").font.color.rgb = RGBColor(0x55, 0x60, 0x70)
    doc.add_paragraph("Say the English text. The grey italic line is the Russian meaning. "
                      "Boxes marked DO are actions on screen, not spoken.").runs[0].italic = True
    t = doc.add_table(rows=1, cols=3)
    t.style = "Table Grid"
    for i, v in enumerate(("Part", "Time", "Speaker")):
        c = t.rows[0].cells[i]
        c.text = ""
        c.paragraphs[0].add_run(v).bold = True
    for title, tm, sp, _ in PARTS:
        row = t.add_row().cells
        row[0].text, row[1].text, row[2].text = title, tm, sp
    sp_ = doc.add_paragraph()
    sp_.paragraph_format.space_before = Pt(14)
    r_ = sp_.add_run("Before you start — who opens what")
    r_.bold, r_.font.size, r_.font.color.rgb = True, Pt(14), RGBColor(0x0F, 0x2A, 0x4A)
    st_ = doc.add_table(rows=1, cols=2)
    st_.style = "Table Grid"
    for i, v in enumerate(("Who", "What to open")):
        st_.rows[0].cells[i].text = ""
        st_.rows[0].cells[i].paragraphs[0].add_run(v).bold = True
    for w, en, ru in SETUP:
        row = st_.add_row().cells
        row[0].text = w
        row[1].text = ""
        row[1].paragraphs[0].add_run(en.replace("`", ""))
        rr_ = row[1].add_paragraph().add_run(ru)
        rr_.italic, rr_.font.size = True, Pt(9)
        rr_.font.color.rgb = RGBColor(0x80, 0x88, 0x96)
    for title, tm, sp, lines in PARTS:
        hp = doc.add_paragraph()
        hp.paragraph_format.space_before = Pt(16)
        hp.paragraph_format.keep_with_next = True
        hr = hp.add_run(f"{title}  ·  {tm}  ·  {sp}")
        hr.bold, hr.font.size, hr.font.color.rgb = True, Pt(14), RGBColor(0x0F, 0x2A, 0x4A)
        scr = doc.add_paragraph()
        scr.paragraph_format.keep_with_next = True
        sr = scr.add_run("Screen: " + SCREEN[title])
        sr.bold, sr.font.size = True, Pt(10)
        sr.font.color.rgb = RGBColor(0x1D, 0x4E, 0xD8)
        for who, slide, en, ru in lines:
            para = doc.add_paragraph()
            para.paragraph_format.space_after = Pt(2)
            para.paragraph_format.keep_with_next = True
            if who == "DO":
                rr = para.add_run(f"▶ DO (slide {slide}): ")
                rr.bold = True
                rr.font.color.rgb = RGBColor(0x64, 0x74, 0x8B)
                para.add_run(en).italic = True
            else:
                rr = para.add_run(f"{who.upper()}  ·  slide {slide}")
                rr.bold, rr.font.size = True, Pt(9.5)
                rr.font.color.rgb = colors[who]
                body = doc.add_paragraph()
                body.paragraph_format.space_after = Pt(1)
                body.paragraph_format.keep_with_next = True
                body.add_run(en).font.size = Pt(12)
            tr = doc.add_paragraph()
            tr.paragraph_format.space_after = Pt(8)
            rt = tr.add_run(ru)
            rt.italic, rt.font.size = True, Pt(9.5)
            rt.font.color.rgb = RGBColor(0x80, 0x88, 0x96)
    doc.add_paragraph().add_run("Tips").bold = True
    for tip in TIPS:
        doc.add_paragraph(tip.replace("`", ""), style="List Bullet")
    foot = sec.footer.paragraphs[0]
    foot.alignment = WD_ALIGN_PARAGRAPH.CENTER
    fr = foot.add_run("PitchLab · Abay, Zakir")
    fr.font.size = Pt(8.5)
    doc.core_properties.author = "Abay, Zakir"
    doc.save(os.path.join(ROOT, "docs", "PitchLab_Speech.docx"))


if __name__ == "__main__":
    build_md()
    build_docx()
    words = {s: 0 for s in ("Abay", "Zakir")}
    for _, _, _, lines in PARTS:
        for who, _, en, _ in lines:
            if who in words:
                words[who] += len(en.split())
    print("docs/SPEECH_SCRIPT.md, docs/PitchLab_Speech.docx", words,
          "≈ minutes at 125 wpm:", {k: round(v / 125, 1) for k, v in words.items()})
