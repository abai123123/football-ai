"""Build the project report: docs/PitchLab_Report.docx  (python-docx)

    .venv/bin/python scripts/build_report.py
"""
import os

from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IMG = os.path.join(ROOT, "docs", "img")
OUT = os.path.join(ROOT, "docs", "PitchLab_Report.docx")

NAVY = RGBColor(0x0F, 0x2A, 0x4A)
TEAL = RGBColor(0x0F, 0x76, 0x6E)
GREY = RGBColor(0x55, 0x60, 0x70)

doc = Document()
sec = doc.sections[0]
sec.page_width, sec.page_height = Cm(21), Cm(29.7)
for side in ("left_margin", "right_margin"):
    setattr(sec, side, Cm(2.2))
sec.top_margin = sec.bottom_margin = Cm(2)

st = doc.styles
st["Normal"].font.name = "Arial"
st["Normal"].font.size = Pt(10.5)
st["Normal"].paragraph_format.space_after = Pt(6)
st["Normal"].paragraph_format.line_spacing = 1.15
for name, size, color, before in (("Title", 26, NAVY, 0), ("Heading 1", 16, NAVY, 18), ("Heading 2", 12.5, TEAL, 12)):
    s = st[name]
    s.font.name = "Arial"
    s.font.size = Pt(size)
    s.font.bold = True
    s.font.color.rgb = color
    s.paragraph_format.space_before = Pt(before)
    s.paragraph_format.space_after = Pt(6)
    s.paragraph_format.keep_with_next = True
    rpr = s.element.get_or_add_rPr()
    fonts = rpr.find(qn("w:rFonts"))
    if fonts is None:
        fonts = OxmlElement("w:rFonts")
        rpr.append(fonts)
    for a in ("w:ascii", "w:hAnsi", "w:cs", "w:eastAsia"):
        fonts.set(qn(a), "Arial")
for name in ("List Bullet", "List Number"):
    st[name].font.name = "Arial"
    st[name].font.size = Pt(10.5)


def p(text, bold_prefix=None, italic=False, color=None, size=None, align=None):
    para = doc.add_paragraph()
    if bold_prefix:
        r = para.add_run(bold_prefix)
        r.bold = True
    r = para.add_run(text)
    r.italic = italic
    if color:
        r.font.color.rgb = color
    if size:
        r.font.size = Pt(size)
    if align:
        para.alignment = align
    return para


def bullets(items, style="List Bullet"):
    for it in items:
        para = doc.add_paragraph(style=style)
        if isinstance(it, tuple):
            para.add_run(it[0]).bold = True
            para.add_run(it[1])
        else:
            para.add_run(it)


def shade(cell, hex_color):
    tc = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), hex_color)
    tc.append(shd)


def table(header, rows, widths):
    t = doc.add_table(rows=1 if header else 0, cols=len(widths))
    t.style = "Table Grid"
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    t.autofit = False
    for i, h in enumerate(header or []):
        c = t.rows[0].cells[i]
        c.text = ""
        r = c.paragraphs[0].add_run(h)
        r.bold = True
        r.font.size = Pt(9.5)
        r.font.color.rgb = RGBColor(0xFF, 0xFF, 0xFF)
        shade(c, "0F2A4A")
    for k, row in enumerate(rows):
        cells = t.add_row().cells
        for i, v in enumerate(row):
            cells[i].text = ""
            r = cells[i].paragraphs[0].add_run(str(v))
            r.font.size = Pt(9.5)
            if k % 2:
                shade(cells[i], "F1F5F9")
    for row in t.rows:
        for i, w in enumerate(widths):
            row.cells[i].width = Cm(w)
    doc.add_paragraph()
    return t


def image(name, width_cm, caption):
    doc.add_picture(os.path.join(IMG, name), width=Cm(width_cm))
    doc.paragraphs[-1].alignment = WD_ALIGN_PARAGRAPH.CENTER
    p(caption, italic=True, color=GREY, size=9, align=WD_ALIGN_PARAGRAPH.CENTER)


def code(text):
    para = doc.add_paragraph()
    para.paragraph_format.left_indent = Cm(0.5)
    r = para.add_run(text)
    r.font.name = "Courier New"
    r.font.size = Pt(9)
    shading = OxmlElement("w:shd")
    shading.set(qn("w:val"), "clear")
    shading.set(qn("w:fill"), "F1F5F9")
    para._p.get_or_add_pPr().append(shading)


def page_break():
    doc.add_paragraph().add_run().add_break(WD_BREAK.PAGE)


# ------------------------------------------------------------------ title page
for _ in range(5):
    doc.add_paragraph()
doc.add_paragraph("PitchLab", style="Title").alignment = WD_ALIGN_PARAGRAPH.CENTER
p("3D football analytics on real match data", size=16, color=TEAL, align=WD_ALIGN_PARAGRAPH.CENTER)
p("Project report", size=13, align=WD_ALIGN_PARAGRAPH.CENTER)
p("Abay · Zakir", size=13, bold_prefix=None, color=NAVY, align=WD_ALIGN_PARAGRAPH.CENTER)
for _ in range(6):
    doc.add_paragraph()
table(None, [["Course", "Database Systems — project defense"],
                 ["Team", "PitchLab"],
                 ["Members", "Abay, Zakir"],
                 ["Date", "December 2026"],
                 ["Repository", "https://github.com/abai123123/football-ai"]], [4, 10])
page_break()

# ------------------------------------------------------------------ 1
doc.add_heading("1. Problem statement and objectives", level=1)
p("Football matches produce thousands of on-ball actions, but fans, students and amateur coaches usually see "
  "only the score and a few totals. Professional analysis tools that show tactics, chances and individual "
  "mistakes are expensive and closed. Free event data exists (StatsBomb Open Data), but it is raw JSON that "
  "is hard to explore without programming.")
p("Target users: football students and amateur coaches, analysts and fans who want to understand why a "
  "match ended the way it did.")
p("Objectives:", bold_prefix=None)
bullets([
    "Design a normalized PostgreSQL database for real match event data and import a full tournament (FIFA World Cup 2022: 64 matches).",
    "Build a web application that reads this data through a REST API and shows matches, players and tactics.",
    "Visualize tactics and key episodes in 3D, and explain for every player what should have been done in an episode.",
    "Compare expected (xG) and real results, and add a local AI assistant that writes analysis from the stored numbers.",
    "Support full CRUD on user data (analyst notes) and handle errors such as an unavailable database.",
])

# ------------------------------------------------------------------ 2
doc.add_heading("2. Proposed solution", level=1)
p("PitchLab is a local web application. A Python ETL script downloads StatsBomb Open Data and stores it in "
  "PostgreSQL. A Flask backend runs SQL queries and analysis in Python and returns JSON. The browser renders "
  "pages, charts and Three.js 3D scenes. A local language model (Ollama, qwen2.5:3b) writes match, player and "
  "episode reports from facts prepared by the backend.")
doc.add_heading("2.1 Functional requirements", level=2)
table(["ID", "Requirement", "Status"], [
    ["FR1", "Import real matches, lineups, events and shot freeze frames into PostgreSQL", "Done"],
    ["FR2", "List matches with filters (stage, team, search) and show match details", "Done"],
    ["FR3", "3D tactics: formation, average positions, pass network, shots, heatmap, risk and pressing zones, attack channels", "Done"],
    ["FR4", "3D replay of a match reconstructed from events, slow motion on goals, first-person view", "Done"],
    ["FR5", "Detect goals, big chances and mistakes; show each episode in 3D with advice for every player", "Done"],
    ["FR6", "Player profile with 3D model, radar of percentiles, heatmap and match ratings", "Done"],
    ["FR7", "Expected vs real: deserved result per match, pre-match forecast, tournament xG table", "Done"],
    ["FR8", "Analyst notes: create, read, update, delete", "Done"],
    ["FR9", "AI reports and questions about a match, with cache and a fallback without AI", "Done"],
    ["FR10", "Search (Cmd/Ctrl+K), head-to-head player comparison, five visual themes", "Done"],
], [1.4, 12.4, 2.2])
doc.add_heading("2.2 Non-functional requirements", level=2)
table(["Area", "Requirement", "Measured result"], [
    ["Performance", "API answers in < 0.5 s for normal pages", "0.01–0.1 s per endpoint; whole-tournament analytics 1.3 s once, then cached"],
    ["Performance", "Smooth 3D", "60 frames per second in the replay"],
    ["Reliability", "No crash if PostgreSQL or Ollama is down", "HTTP 503 with a message; AI falls back to a rule-based report after 30 s"],
    ["Consistency", "No partial imports or invalid rows", "One transaction per match; FK, CHECK and UNIQUE constraints"],
    ["Security", "No SQL injection, no secrets in Git", "Parameterized queries (tested); credentials in .env only"],
    ["Portability", "Works offline after setup", "Three.js stored in the project; local AI; only fonts need internet"],
    ["Usability", "Clear Russian interface, responsive layout", "Russian UI, mobile layout, 5 themes"],
], [2.6, 6, 7.4])

# ------------------------------------------------------------------ 3
doc.add_heading("3. Architecture", level=1)
image("architecture.png", 16, "Figure 1. System architecture")
table(["Layer", "Technology", "Responsibility"], [
    ["Frontend", "HTML, CSS, JavaScript modules, Three.js 0.170", "Pages, router, 3D scenes, charts, themes; calls the API with fetch()"],
    ["Backend", "Python 3.9, Flask 3.1", "REST API, validation, error handling, analysis (analysis.py, insights.py)"],
    ["Data access", "psycopg2 2.9, connection pool", "db.py: query(), execute(), commit / rollback"],
    ["Database", "PostgreSQL 19", "12 tables + 1 view, constraints, indexes"],
    ["AI", "Ollama, qwen2.5:3b", "Text reports, streamed to the browser, cached in ai_reports"],
    ["ETL", "Python script", "Downloads StatsBomb JSON and bulk-inserts it"],
], [2.6, 5.4, 8])
p("Communication: the browser sends HTTP requests to /api/... and receives JSON; AI texts are streamed as plain "
  "text. The backend talks to PostgreSQL with SQL over psycopg2 and to Ollama over its HTTP API.")

# ------------------------------------------------------------------ 4
doc.add_heading("4. Database design", level=1)
doc.add_heading("4.1 Choice of DBMS", level=2)
p("PostgreSQL was chosen because the data is strongly relational (match – team – player – event), the project "
  "needs foreign keys and CHECK constraints to keep it consistent, the statistics use aggregate FILTER clauses "
  "and views, flexible event details fit the JSONB type, and it is free and runs locally through Postgres.app. "
  "pgAdmin is used to inspect the data.")
doc.add_heading("4.2 ER diagram", level=2)
image("er-diagram.png", 16.5, "Figure 2. Entity-relationship diagram (arrows go from the many side to the one side)")
doc.add_heading("4.3 Tables and relationships", level=2)
table(["Table", "Key / relations", "Purpose"], [
    ["competitions", "PK (competition_id, season_id)", "Tournament season"],
    ["teams", "PK team_id; UNIQUE name", "National teams and kit colours"],
    ["players", "PK player_id", "829 players"],
    ["matches", "PK match_id; FK to competitions and twice to teams", "64 matches, score, stage, stadium"],
    ["lineups", "PK (match_id, player_id); FK match, player, team", "Who played, minutes, cards (M:N match–player)"],
    ["formations / formation_positions", "FK match, team / PK (formation_id, player_id)", "Starting formation and tactical changes"],
    ["events", "PK event_id (UUID); FK match, team, player, recipient", "234 266 actions with coordinates, outcome, xG, JSONB details"],
    ["freeze_frames", "PK (event_id, player_id); FK event, player", "All player positions at each shot"],
    ["notes", "PK note_id; FK match / player / event (optional)", "Analyst notes — CRUD from the site"],
    ["ai_reports", "PK report_id; UNIQUE (type, key, model)", "Cached AI texts"],
    ["player_match_stats (view)", "GROUP BY over events", "Goals, xG, passes, tackles… per player per match"],
], [4.2, 6.3, 5.5])
doc.add_heading("4.4 Keys, constraints and normalization", level=2)
bullets([
    ("Primary keys: ", "natural ids from the data source (team_id, player_id, match_id, event_id UUID), composite keys for link tables, SERIAL for user data."),
    ("Foreign keys: ", "ON DELETE CASCADE for data owned by a match (lineups, events, formations, freeze frames, notes); plain references to teams and players."),
    ("CHECK constraints: ", "scores ≥ 0, xG between 0 and 1, shirt number 0–99, position 1–25, colour format #RRGGBB, note tag in an allowed list, non-empty title, home team ≠ away team."),
    ("UNIQUE: ", "team name, (match_id, idx) for events, (subject_type, subject_key, model) for AI reports."),
    ("Normalization (3NF): ", "names are stored once; matches and events reference ids; many-to-many relations use link tables; derived statistics are computed by a view instead of being stored."),
    ("Indexes: ", "events (match_id, type), events (player_id), lineups (player_id), notes (match_id), notes (player_id)."),
])
doc.add_heading("4.5 Consistency and concurrency", level=2)
bullets([
    "Each match is imported in one transaction: all rows of the match or none.",
    "Re-importing a match deletes its old rows first; cascades remove dependent rows.",
    "AI reports are saved with INSERT … ON CONFLICT DO UPDATE, so two simultaneous requests cannot create duplicates.",
    "Every request uses its own pooled connection; any exception triggers a rollback.",
])

# ------------------------------------------------------------------ 5
doc.add_heading("5. Backend–database interaction", level=1)
p("The backend connects with the psycopg2 driver through a ThreadedConnectionPool (1–10 connections, 5 s "
  "timeout). Settings come from the .env file. No ORM is used: SQL is written by hand and always passed with "
  "parameters, which prevents SQL injection and makes every query easy to show during the defense.")
code("with connection() as conn:              # db.py\n"
     "    cur = conn.cursor(cursor_factory=RealDictCursor)\n"
     "    cur.execute(sql, params)            # params are sent separately from the SQL text\n"
     "# commit on success, rollback on any exception")
table(["User action", "Endpoint", "SQL"], [
    ["Save a note (Create)", "POST /api/notes", "INSERT INTO notes … RETURNING note_id"],
    ["Open notes (Read)", "GET /api/notes?match_id=", "SELECT … FROM notes LEFT JOIN players, matches, teams"],
    ["Edit a note (Update)", "PUT /api/notes/<id>", "UPDATE notes SET …, updated_at = now() WHERE note_id = %s"],
    ["Delete a note (Delete)", "DELETE /api/notes/<id>", "DELETE FROM notes WHERE note_id = %s"],
    ["Open 3D tactics", "GET /api/matches/<id>/tactics", "SELECT player_id, AVG(x), AVG(y) … GROUP BY …"],
    ["Open a player", "GET /api/players/<id>", "SUM(...) over the player_match_stats view"],
], [4, 4.8, 7.2])
doc.add_heading("5.1 Validation, authentication and error handling", level=2)
bullets([
    ("Validation: ", "note_payload() checks JSON type, title length 1–120, body ≤ 4000, tag, and that the note belongs to a match, player or episode; the database repeats the checks with constraints."),
    ("Errors: ", "invalid input or a constraint violation → HTTP 400 with a message; unknown id → 404; database unreachable → 503 'База данных недоступна'; the frontend shows a toast instead of crashing."),
    ("If a query fails: ", "the transaction is rolled back, nothing is half-written, and the error is reported."),
    ("If the database is down: ", "the pool is reset and every API call returns 503; the status dot in the header turns red."),
    ("Authentication / authorization: ", "the application is a single-user local tool and has no login. Write access is limited by running on localhost; for a shared demo link this is a known limitation (see section 8)."),
])
image("request-trace.png", 15, "Figure 3. One request traced end to end: user action → frontend → API → backend → database → response")

# ------------------------------------------------------------------ 6
doc.add_heading("6. Implementation", level=1)
bullets([
    ("Data import: ", "scripts/import_statsbomb.py downloads 64 matches in parallel (6 threads), converts each event to one row (coordinates, outcome, xG, JSONB details) and bulk-inserts with execute_values."),
    ("Tactics: ", "average positions of every player from his on-ball actions, pass network from completed passes (≥ 3), heatmaps in 5-yard cells, pressing density, risk zones and attack channels."),
    ("Episodes: ", "every goal, every chance with xG ≥ 0.2 and every shot that followed a ball loss in the defending team's half. The attack chain starts where the defending team lost the ball."),
    ("Advice: ", "rule-based geometry on the freeze frame — better passing option (chance quality from angle, distance and blockers), goalkeeper offset from the ideal position, distance of the nearest defender, unmarked attackers, late recovery runs."),
    ("Probabilities: ", "each shot is an independent chance with probability = its xG; the exact goal distribution is computed by convolution and gives P(win/draw/loss). The pre-match forecast uses a Poisson model on earlier matches."),
    ("3D: ", "Three.js stadium, pitch, animated low-poly players with joints, ball physics along recorded paths, theme effects (snow, pumpkins, neon)."),
    ("AI: ", "prompts contain only prepared numbers; answers are streamed, stored in ai_reports and replaced by a rule-based report if the model is unavailable."),
])

# ------------------------------------------------------------------ 7
doc.add_heading("7. Testing and results", level=1)
p("Automated tests use pytest and run against the real database (tests/). Destructive checks run inside "
  "transactions that are rolled back, so the data is not changed.")
table(["Test file", "Tests", "What is checked"], [
    ["test_database.py", "9", "Imported data counts, real final score, view excludes shoot-outs, FK / CHECK / UNIQUE rejections, ON DELETE CASCADE"],
    ["test_api.py", "15", "All read endpoints, notes CRUD, validation (400), unknown ids (404), SQL injection attempt, database down (503), AI fallback"],
    ["test_analysis.py", "6", "Probability maths, chance-quality model, geometry, ratings, attack channels"],
    ["Total", "30", "30 passed, 0 failed, 1.5 s"],
], [3.6, 1.6, 10.8])
p("Manual testing: all pages and five themes in the browser, the 3D replay at 60 fps, episodes, search, "
  "comparison, notes visible in pgAdmin after creation, behaviour with PostgreSQL stopped, the public link from "
  "another network. The numbers were checked against the real tournament: Mbappé 8 goals, Messi 7, final 3:3.")

# ------------------------------------------------------------------ 8
doc.add_heading("8. Results, challenges and limitations", level=1)
doc.add_heading("8.1 What works", level=2)
p("All functional requirements FR1–FR10 are implemented and tested. The full World Cup 2022 is in the database "
  "(64 matches, 234 266 events, 20 327 freeze-frame positions, 829 players).")
doc.add_heading("8.2 Main technical problems and solutions", level=2)
table(["Problem", "Solution"], [
    ["pgAdmin error: role \"postgres\" does not exist (Postgres.app)", "Use the macOS user name as DB_USER, configured in .env"],
    ["Port 5000 returned an empty page on macOS", "AirPlay uses port 5000 — the app runs on 5001"],
    ["Top scorers had too many goals", "The view now excludes the penalty shoot-out (period 5)"],
    ["First version: the AI could generate DELETE without WHERE", "Whitelist of allowed statements and a rule against DELETE without WHERE; later the AI was limited to read-only analysis"],
    ["Flask debug mode would be reachable through the public link", "Debug is off by default; share.sh never enables it"],
    ["Players jumped in the replay", "Speed-limited movement in game time, smoothed targets, team shape follows a smoothed ball"],
    ["Episodes were hard to understand", "Step-by-step story: numbered touches, captions, timeline, camera framing"],
    ["Small AI model sometimes answers vaguely", "Fixed 'quick questions' computed in SQL; glossary in the prompt; rule-based fallback"],
], [7, 9])
doc.add_heading("8.3 Limitations", level=2)
bullets([
    "Event data gives player positions only at the moment of an action (all players only at shots), so positions between events in the replay are estimated.",
    "Advice is rule-based geometry, not a trained model.",
    "No user accounts: anyone with the shared link can write notes.",
    "The local AI model is small (3B parameters); answers are sometimes simple.",
])
doc.add_heading("8.4 Next steps", level=2)
bullets([
    "User accounts with hashed passwords and roles (analyst / guest), notes owned by users.",
    "Import more tournaments (UEFA Euro 2024 is supported by the importer).",
    "Use 360° tracking frames to show real positions between events.",
    "Deploy to a server with managed PostgreSQL and HTTPS.",
])

# ------------------------------------------------------------------ 9
doc.add_heading("9. Conclusion", level=1)
p("The project shows a complete path from open raw data to an interactive application: a normalized PostgreSQL "
  "schema with enforced consistency, a REST backend with parameterized SQL and clear error handling, and a "
  "frontend that turns the stored events into 3D tactics, episode analysis and expected-vs-real statistics. "
  "Every number on the screen can be traced back to a SQL query on the database.")

doc.add_heading("Appendix. How to run", level=1)
code("git clone https://github.com/abai123123/football-ai.git && cd football-ai\n"
     "open Postgres.app and Ollama\n"
     ".venv/bin/python app.py                      # http://localhost:5001\n"
     ".venv/bin/python -m pytest tests -v          # tests\n"
     "./share.sh                                   # optional public link")

# header on every page except the title page: authors and repository
sec.different_first_page_header_footer = True
hdr = sec.header.paragraphs[0]
hdr.alignment = WD_ALIGN_PARAGRAPH.RIGHT
hr = hdr.add_run("PitchLab · Abay, Zakir · github.com/abai123123/football-ai")
hr.font.size = Pt(8.5)
hr.font.color.rgb = GREY
doc.core_properties.author = "Abay, Zakir"
doc.core_properties.title = "PitchLab — Project report"

# page numbers in the footer
footer = sec.footer.paragraphs[0]
footer.alignment = WD_ALIGN_PARAGRAPH.CENTER
run = footer.add_run()
for tag, text in (("begin", None), (None, "PAGE"), ("end", None)):
    if tag:
        el = OxmlElement("w:fldChar")
        el.set(qn("w:fldCharType"), tag)
    else:
        el = OxmlElement("w:instrText")
        el.set(qn("xml:space"), "preserve")
        el.text = text
    run._r.append(el)

doc.save(OUT)
print(OUT)
