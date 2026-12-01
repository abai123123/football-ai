"""Build the defense slides: docs/PitchLab_Slides.pptx  (python-pptx)

    .venv/bin/python scripts/build_slides.py
Structure follows the 6 parts of the defense guidelines; speaker notes on every slide.
"""
import os

from pptx import Presentation
from pptx.chart.data import CategoryChartData
from pptx.dml.color import RGBColor
from pptx.enum.chart import XL_CHART_TYPE, XL_LEGEND_POSITION, XL_LABEL_POSITION
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.util import Inches, Pt

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IMG = os.path.join(ROOT, "docs", "img")
OUT = os.path.join(ROOT, "docs", "PitchLab_Slides.pptx")

NIGHT = RGBColor(0x08, 0x12, 0x24)      # dominant dark (stadium night)
PITCH = RGBColor(0x14, 0x5C, 0x34)      # grass green
NEON = RGBColor(0x2E, 0xE6, 0x96)       # accent
GOLD = RGBColor(0xFF, 0xC8, 0x3D)       # highlight
INK = RGBColor(0x10, 0x1A, 0x2B)
MUTED = RGBColor(0x5B, 0x67, 0x7A)
CARD = RGBColor(0xF1, 0xF5, 0xF4)
WHITE = RGBColor(0xFF, 0xFF, 0xFF)
RED = RGBColor(0xE5, 0x48, 0x4D)
HEAD, BODY = "Arial", "Calibri"

prs = Presentation()
prs.slide_width, prs.slide_height = Inches(13.333), Inches(7.5)
BLANK = prs.slide_layouts[6]


def bg(slide, color):
    f = slide.background.fill
    f.solid()
    f.fore_color.rgb = color


def text(slide, x, y, w, h, runs, size=16, color=INK, bold=False, font=BODY, align=PP_ALIGN.LEFT,
         anchor=MSO_ANCHOR.TOP, name=None, spacing=6):
    """runs: str | list of paragraphs; a paragraph is str or list of (text, {opts})."""
    tb = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    if name:
        tb.name = name
    tf = tb.text_frame
    tf.word_wrap = True
    tf.margin_left = tf.margin_right = Inches(0.04)
    tf.vertical_anchor = anchor
    paras = runs if isinstance(runs, list) else [runs]
    for i, para in enumerate(paras):
        pg = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        pg.alignment = align
        pg.space_after = Pt(spacing)
        parts = para if isinstance(para, list) else [(para, {})]
        for t, o in parts:
            r = pg.add_run()
            r.text = t
            r.font.name = o.get("font", font)
            r.font.size = Pt(o.get("size", size))
            r.font.bold = o.get("bold", bold)
            r.font.italic = o.get("italic", False)
            r.font.color.rgb = o.get("color", color)
    return tb


def title(slide, t, sub=None, dark=False):
    text(slide, 0.6, 0.38, 12.1, 0.8, t, size=34, bold=True, font=HEAD, color=WHITE if dark else INK, name="Title")
    if sub:
        text(slide, 0.6, 1.12, 12.1, 0.5, sub, size=16, color=NEON if dark else PITCH, name="Subtitle")


def card(slide, x, y, w, h, fill=CARD, line=None):
    s = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(x), Inches(y), Inches(w), Inches(h))
    s.adjustments[0] = 0.08
    s.fill.solid()
    s.fill.fore_color.rgb = fill
    if line:
        s.line.color.rgb = line
        s.line.width = Pt(1.25)
    else:
        s.line.fill.background()
    s.shadow.inherit = False
    return s


def badge(slide, x, y, label, fill=PITCH, color=WHITE, d=0.62, size=18):
    c = slide.shapes.add_shape(MSO_SHAPE.OVAL, Inches(x), Inches(y), Inches(d), Inches(d))
    c.fill.solid()
    c.fill.fore_color.rgb = fill
    c.line.fill.background()
    c.shadow.inherit = False
    tf = c.text_frame
    tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0
    tf.vertical_anchor = MSO_ANCHOR.MIDDLE
    p = tf.paragraphs[0]
    p.alignment = PP_ALIGN.CENTER
    r = p.add_run()
    r.text = label
    r.font.size, r.font.bold, r.font.name = Pt(size), True, HEAD
    r.font.color.rgb = color
    return c


def picture(slide, name, x, y, w=None, h=None):
    args = {}
    if w:
        args["width"] = Inches(w)
    if h:
        args["height"] = Inches(h)
    return slide.shapes.add_picture(os.path.join(IMG, name), Inches(x), Inches(y), **args)


def part(slide, n, label, dark=False):
    text(slide, 9.3, 0.14, 3.5, 0.3, f"PART {n} · {label}".upper(), size=11, bold=True,
         color=NEON if dark else MUTED, align=PP_ALIGN.RIGHT, name="Part")


def footer(slide, dark=False):
    text(slide, 0.6, 7.0, 6, 0.3, "PitchLab · Abay & Zakir · github.com/abai123123/football-ai", size=10,
         color=RGBColor(0x8A, 0x97, 0xAB) if dark else MUTED, name="Footer")


def new(dark=False):
    s = prs.slides.add_slide(BLANK)
    bg(s, NIGHT if dark else WHITE)
    return s


def notes(slide, t):
    slide.notes_slide.notes_text_frame.text = t


# ------------------------------------------------------------------ 1 title
s = new(dark=True)
text(s, 0.8, 1.2, 8, 0.5, "DATABASE PROJECT DEFENSE", size=14, bold=True, color=NEON)
text(s, 0.8, 1.75, 8.5, 1.6, "PitchLab", size=72, bold=True, font=HEAD, color=WHITE)
text(s, 0.8, 3.15, 8.5, 1.1, "3D football analytics on real match data", size=26, color=WHITE)
text(s, 0.8, 4.3, 7.8, 0.9, "PostgreSQL · Flask · Three.js · local AI (Ollama)", size=16, color=RGBColor(0x9F, 0xB3, 0xC8))
text(s, 0.8, 6.3, 8, 0.5, "Abay · Zakir     December 2026", size=14, color=RGBColor(0x9F, 0xB3, 0xC8))
for i, (v, l) in enumerate((("64", "real matches"), ("234 266", "events in PostgreSQL"), ("30 / 30", "automated tests pass"))):
    y = 1.5 + i * 1.6
    card(s, 9.3, y, 3.4, 1.35, fill=RGBColor(0x12, 0x22, 0x3D))
    text(s, 9.5, y + 0.12, 3.0, 0.7, v, size=36, bold=True, font=HEAD, color=GOLD if i == 0 else NEON)
    text(s, 9.5, y + 0.82, 3.0, 0.4, l, size=14, color=WHITE)
notes(s, "Hello, we are presenting PitchLab: a web application that analyses real football matches of the 2022 "
         "World Cup. All data is stored in PostgreSQL, the backend is Flask, the 3D is Three.js and a local AI "
         "model writes analysis. In ten minutes: overview, architecture, database, backend-database interaction, "
         "live demo and results.")

# ------------------------------------------------------------------ 2 overview
s = new()
part(s, 1, "Overview")
title(s, "From raw match data to football understanding", "Problem · users · features · value")
cards = [
    ("1", "Problem", "Fans and students see only the score. Real event data exists but is raw JSON that is hard to explore."),
    ("2", "Users", "Football students, amateur coaches, analysts and fans who want to know why a match ended that way."),
    ("3", "Features", "3D tactics and replay, episode analysis with advice for every player, xG vs real results, AI reports, notes."),
    ("4", "Value", "Every number on screen comes from a SQL query on real data — explainable, free and runs offline."),
]
for i, (n, h, b) in enumerate(cards):
    x = 0.6 + i * 3.1
    card(s, x, 2.0, 2.85, 4.4)
    badge(s, x + 0.3, 2.3, n)
    text(s, x + 0.3, 3.1, 2.35, 0.5, h, size=20, bold=True, font=HEAD)
    text(s, x + 0.3, 3.65, 2.35, 2.6, b, size=15, color=INK)
footer(s)
notes(s, "The problem: thousands of actions per match, but people only see the score. StatsBomb publishes the events "
         "for free, but as raw JSON. Our users are students, amateur coaches and fans. The main features are 3D tactics "
         "and replay, analysis of goals and mistakes with advice for every player, expected goals versus real results, "
         "AI reports and notes. The value is that everything is explainable: each number comes from a SQL query.")

# ------------------------------------------------------------------ 3 architecture
s = new()
part(s, 2, "Architecture")
title(s, "Three layers talking over HTTP and SQL", "Browser ↔ REST JSON ↔ Flask ↔ psycopg2 ↔ PostgreSQL")
picture(s, "architecture.png", 0.6, 1.75, w=8.1)
for i, (h, b) in enumerate((("Frontend", "Single-page app, ES modules, Three.js 3D, SVG charts, 5 themes"),
                             ("Backend", "Flask REST API, validation, error handling, analytics in Python"),
                             ("Database", "PostgreSQL 19, 12 tables + view, constraints and indexes"),
                             ("AI", "Ollama qwen2.5:3b, streamed, cached, rule-based fallback"))):
    y = 1.85 + i * 1.22
    card(s, 9.0, y, 3.75, 1.05)
    text(s, 9.2, y + 0.08, 3.4, 0.4, h, size=16, bold=True, font=HEAD, color=PITCH)
    text(s, 9.2, y + 0.45, 3.4, 0.6, b, size=13)
footer(s)
notes(s, "The browser is a single-page application. It calls our REST API with fetch and gets JSON. Flask validates "
         "input, runs SQL through psycopg2 and does the analysis in Python. PostgreSQL stores everything. The local AI "
         "only receives numbers prepared by the backend. The import script loads open data from StatsBomb.")

# ------------------------------------------------------------------ 4 technologies
s = new()
part(s, 2, "Architecture")
title(s, "Main modules and technologies", "Each file has one job")
mods = [
    ("app.py", "Flask routes, validation, 400 / 404 / 503 handlers"),
    ("db.py", "Connection pool, query(), execute(), commit / rollback"),
    ("analysis.py · insights.py", "Tactics, episodes, advice, probabilities, zones"),
    ("ai.py", "Prompts, streaming, cache in ai_reports, fallback"),
    ("static/js", "Router, pages, Three.js scenes, charts, themes"),
    ("scripts/import_statsbomb.py", "ETL: JSON → PostgreSQL, one transaction per match"),
]
for i, (h, b) in enumerate(mods):
    col, row = i % 3, i // 3
    x, y = 0.6 + col * 4.1, 1.95 + row * 2.45
    card(s, x, y, 3.85, 2.15)
    badge(s, x + 0.3, y + 0.3, str(i + 1), fill=NIGHT, color=NEON, d=0.55, size=16)
    text(s, x + 1.0, y + 0.32, 2.7, 0.55, h, size=16, bold=True, font=HEAD)
    text(s, x + 0.3, y + 1.05, 3.3, 1.0, b, size=15)
footer(s)
notes(s, "Languages: Python 3.9 on the server, JavaScript in the browser, SQL in the database. Frameworks and "
         "libraries: Flask, psycopg2, Three.js, pytest. Each module has one responsibility; we can open any of these "
         "files during questions.")

# ------------------------------------------------------------------ 5 database numbers
s = new()
part(s, 3, "Database design")
title(s, "Why PostgreSQL", "Relational data, strict consistency, powerful aggregates")
stats = (("12", "tables + 1 view"), ("234 266", "events"), ("20 327", "player positions at shots"), ("70 MB", "on disk"))
for i, (v, l) in enumerate(stats):
    x = 0.6 + i * 3.1
    text(s, x, 1.95, 2.9, 0.9, v, size=44, bold=True, font=HEAD, color=PITCH)
    text(s, x, 2.85, 2.9, 0.4, l, size=15, color=MUTED)
reasons = [
    [("Relational: ", {"bold": True}), ("match ↔ teams ↔ players ↔ events — joins everywhere", {})],
    [("Consistency: ", {"bold": True}), ("foreign keys, CHECK and UNIQUE constraints, transactions", {})],
    [("Analytics: ", {"bold": True}), ("COUNT(*) FILTER (WHERE …), views, MODE() WITHIN GROUP", {})],
    [("Flexible: ", {"bold": True}), ("JSONB for event details that differ by event type", {})],
    [("Practical: ", {"bold": True}), ("free, local (Postgres.app), inspected with pgAdmin", {})],
]
card(s, 0.6, 3.6, 12.1, 3.2)
text(s, 0.95, 3.85, 11.4, 2.9, reasons, size=17, spacing=10)
footer(s)
notes(s, "We chose PostgreSQL because our data is strongly relational: a match has two teams, players, thousands of "
         "events. We need foreign keys and CHECK constraints to keep it consistent. The statistics use FILTER clauses "
         "and a view. Event details differ by type, so they go to a JSONB column. And it is free and runs locally.")

# ------------------------------------------------------------------ 6 ER diagram
s = new()
part(s, 3, "Database design")
title(s, "ER diagram")
picture(s, "er-diagram.png", 1.55, 1.15, h=5.75)
footer(s)
notes(s, "Center: matches, with foreign keys to competitions and twice to teams (home and away). lineups is the "
         "many-to-many link between matches and players, with a composite primary key. events belong to a match, a "
         "team and a player; freeze_frames store all player positions at each shot. notes and ai_reports are written "
         "by the application. player_match_stats is a view computed from events.")

# ------------------------------------------------------------------ 7 keys & consistency
s = new()
part(s, 3, "Database design")
title(s, "Keys, constraints and consistency", "The database itself refuses bad data")
left = [
    [("Primary keys  ", {"bold": True, "color": PITCH}), ("natural ids from the source, UUID for events, composite for link tables", {})],
    [("Foreign keys  ", {"bold": True, "color": PITCH}), ("ON DELETE CASCADE for data owned by a match", {})],
    [("CHECK  ", {"bold": True, "color": PITCH}), ("score ≥ 0 · xG 0–1 · shirt 0–99 · tag in list · title not empty", {})],
    [("UNIQUE  ", {"bold": True, "color": PITCH}), ("team name · (match_id, idx) · one AI report per subject", {})],
    [("3NF  ", {"bold": True, "color": PITCH}), ("names stored once, statistics computed by a view", {})],
]
right = [
    [("One transaction per imported match", {"bold": True})], "All rows of a match or none",
    [("Upsert for AI reports", {"bold": True})], "INSERT … ON CONFLICT DO UPDATE — no duplicates under concurrency",
    [("Pooled connections", {"bold": True})], "Each request: own connection, commit or rollback",
]
card(s, 0.6, 1.9, 6.6, 4.3)
text(s, 0.9, 2.15, 6.1, 4.0, left, size=17, spacing=14)
card(s, 7.5, 1.9, 5.2, 4.3, fill=NIGHT)
text(s, 7.8, 2.15, 4.7, 4.5, [[(r[0][0], {"bold": True, "color": NEON, "size": 17})] if isinstance(r, list) else
                              [(r, {"color": WHITE})] for r in right], size=15, spacing=8)
footer(s)
notes(s, "Constraints are in the schema, not only in the code: for example a note with a non-existing match is "
         "rejected by the foreign key, a negative score by a CHECK. Normalization: every name is stored once. "
         "Concurrency: the importer uses one transaction per match, and AI reports use an upsert so two requests at "
         "the same time cannot create duplicates.")

# ------------------------------------------------------------------ 8 backend-database
s = new()
part(s, 4, "Backend–database")
title(s, "How the backend talks to PostgreSQL", "psycopg2 driver · connection pool · parameterized SQL · no ORM")
card(s, 0.6, 1.9, 5.6, 2.0, fill=NIGHT)
text(s, 0.85, 2.05, 5.2, 1.8, ["with connection() as conn:", "    cur = conn.cursor()",
                               "    cur.execute(sql, params)", "# commit on success", "# rollback on any error"],
     size=15, font="Courier New", color=NEON, spacing=2)
text(s, 0.6, 4.2, 5.6, 2.2, [[("Validation  ", {"bold": True}), ("note_payload(): types, lengths, allowed tags", {})],
                              [("Security  ", {"bold": True}), ("parameters only → no SQL injection (tested)", {})],
                              [("Secrets  ", {"bold": True}), ("login in .env, not in Git", {})]], size=15, spacing=10)
rows = [("User action", "Endpoint", "SQL"),
        ("Create note", "POST /api/notes", "INSERT … RETURNING note_id"),
        ("Read notes", "GET /api/notes", "SELECT … LEFT JOIN players, matches"),
        ("Update note", "PUT /api/notes/<id>", "UPDATE … SET updated_at = now()"),
        ("Delete note", "DELETE /api/notes/<id>", "DELETE … WHERE note_id = %s"),
        ("3D tactics", "GET /api/matches/<id>/tactics", "AVG(x), AVG(y) … GROUP BY player")]
tbl = s.shapes.add_table(len(rows), 3, Inches(6.5), Inches(1.9), Inches(6.2), Inches(3.6)).table
for c, w in enumerate((1.45, 2.35, 2.4)):
    tbl.columns[c].width = Inches(w)
for r, row in enumerate(rows):
    for c, v in enumerate(row):
        cell = tbl.cell(r, c)
        cell.text = ""
        run = cell.text_frame.paragraphs[0].add_run()
        run.text = v
        run.font.size = Pt(12.5 if r else 13)
        run.font.bold = r == 0
        run.font.name = BODY
        run.font.color.rgb = WHITE if r == 0 else INK
        cell.fill.solid()
        cell.fill.fore_color.rgb = PITCH if r == 0 else (CARD if r % 2 else WHITE)
footer(s)
notes(s, "We use the psycopg2 driver with a connection pool, no ORM. Every query is written in SQL and sent with "
         "parameters, so user input is never part of the SQL text. The connection context manager commits on success "
         "and rolls back on any error. The table shows how each user action becomes a CRUD operation.")

# ------------------------------------------------------------------ 9 request trace + errors
s = new()
part(s, 4, "Backend–database")
title(s, "One request, end to end", "user action → frontend → API → backend → SQL → response → screen")
picture(s, "request-trace.png", 0.6, 1.75, h=5.1)
errs = (("400", "invalid input or constraint violation", GOLD), ("404", "unknown match, player or note", MUTED),
        ("503", "database unavailable — no crash", RED))
for i, (code, desc, col) in enumerate(errs):
    y = 1.9 + i * 1.35
    card(s, 8.7, y, 4.0, 1.15)
    badge(s, 8.9, y + 0.2, code, fill=col, color=WHITE, d=0.75, size=15)
    text(s, 9.8, y + 0.22, 2.8, 0.8, desc, size=14)
text(s, 8.7, 6.05, 4.0, 0.8, "If Ollama is down: rule-based report from the same data", size=14, bold=True, color=PITCH)
footer(s)
notes(s, "Trace of creating a note: the user clicks Save; notes.js sends POST /api/notes; Flask validates it in "
         "note_payload; db.execute runs INSERT ... RETURNING; PostgreSQL checks the constraints and commits; Flask "
         "returns 201 with the JSON; the page reloads the list and the row is visible in pgAdmin. If the query fails we "
         "roll back and return 400; if the database is down every endpoint returns 503 and the page shows a message.")

# ------------------------------------------------------------------ 10 demo plan
s = new(dark=True)
part(s, 5, "Live demonstration", dark=True)
title(s, "Live demo", "Write → read back → update → delete, and the 3D analysis", dark=True)
steps = ["Open the final Argentina 3:3 France — 3D tactics and replay",
         "Episodes: Mbappé 80' — Messi loses the ball, what should have happened",
         "Write a note → reload the page → it is still there",
         "Show the same row in pgAdmin: SELECT * FROM notes",
         "Edit the note, then delete it — the row disappears",
         "Stop Postgres.app → the site shows «База данных недоступна»"]
for i, st in enumerate(steps):
    y = 1.95 + i * 0.82
    badge(s, 0.8, y, str(i + 1), fill=NEON, color=NIGHT, d=0.58, size=16)
    text(s, 1.6, y + 0.06, 10.5, 0.55, st, size=19, color=WHITE)
footer(s, dark=True)
notes(s, "Now the live demo. (Switch to the browser.) We open the final, show 3D tactics and the replay, then the "
         "80th-minute episode. Then the CRUD part: create a note, reload to show it persists, show the row in pgAdmin, "
         "update and delete it. Finally we stop PostgreSQL to show the error handling.")

# ------------------------------------------------------------------ 11 expected vs real (chart)
s = new()
part(s, 6, "Results")
title(s, "What the data shows: goals vs expected goals", "Computed by SQL over 234 266 events — top scorers of the tournament")
# real numbers straight from the database
import sys as _sys
_sys.path.insert(0, ROOT)
from db import query  # noqa: E402
top = query("""SELECT COALESCE(p.nickname, p.name) AS n, SUM(s.goals)::int AS g, ROUND(SUM(s.xg), 2)::float AS xg
               FROM player_match_stats s JOIN players p USING (player_id)
               GROUP BY 1 ORDER BY g DESC, xg DESC LIMIT 6""")
cd = CategoryChartData()
cd.categories = [r["n"].split(" ")[-1] for r in top]
cd.add_series("Goals", [r["g"] for r in top])
cd.add_series("xG", [r["xg"] for r in top])
ch = s.shapes.add_chart(XL_CHART_TYPE.COLUMN_CLUSTERED, Inches(0.6), Inches(1.75), Inches(8.2), Inches(5.1), cd).chart
ch.has_legend = True
ch.legend.position = XL_LEGEND_POSITION.TOP
ch.legend.include_in_layout = False
ch.legend.font.size = Pt(13)
ch.font.name = BODY
ch.font.size = Pt(12)
ch.value_axis.has_major_gridlines = True
ch.value_axis.major_gridlines.format.line.color.rgb = RGBColor(0xE2, 0xE8, 0xF0)
ch.value_axis.format.line.fill.background()
ch.category_axis.tick_labels.font.size = Pt(13)
for ser, col in zip(ch.plots[0].series, (PITCH, GOLD)):
    ser.format.fill.solid()
    ser.format.fill.fore_color.rgb = col
plot = ch.plots[0]
plot.has_data_labels = True
plot.data_labels.font.size = Pt(11)
plot.data_labels.number_format = "0.#"
plot.data_labels.number_format_is_linked = False
plot.data_labels.position = XL_LABEL_POSITION.OUTSIDE_END
card(s, 9.1, 1.85, 3.6, 4.95, fill=NIGHT)
text(s, 9.35, 2.05, 3.2, 4.7, [[("+3.8", {"size": 40, "bold": True, "color": NEON, "font": HEAD})],
                               [("Mbappé scored 3.8 goals more than his chances were worth", {"color": WHITE})],
                               [("49 %", {"size": 40, "bold": True, "color": GOLD, "font": HEAD})],
                               [("Argentina's win chance in the final by shot quality — the match ended 3:3", {"color": WHITE})]],
     size=15, spacing=10)
footer(s)
notes(s, "An example of the analytics. Green is real goals, gold is expected goals from the quality of chances. Mbappé "
         "scored almost four goals more than expected. For each match we compute exact win, draw and loss "
         "probabilities from all shots: in the final Argentina had 49 percent by shot quality.")

# ------------------------------------------------------------------ 12 results & challenges
s = new()
part(s, 6, "Results and challenges")
title(s, "What works, what was hard, what is next")
cols = [
    ("What works", PITCH, ["All 10 functional requirements", "30 / 30 automated tests pass", "API 0.01–0.1 s · 3D at 60 fps",
                           "Real numbers: Mbappé 8, Messi 7 goals"]),
    ("Problems → solutions", GOLD, ["Shoot-out counted as goals → view excludes period 5",
                                    "Port 5000 taken by AirPlay → port 5001",
                                    "Players jumped in replay → speed-limited movement",
                                    "Debug mode on public link → off by default"]),
    ("Next steps", RED, ["Positions between events are estimated", "No user accounts yet → add login and roles",
                                       "Small AI model → bigger model or API", "Import Euro 2024 (already supported)"]),
]
for i, (h, col, items) in enumerate(cols):
    x = 0.6 + i * 4.1
    card(s, x, 1.55, 3.85, 4.6)
    badge(s, x + 0.3, 1.8, str(i + 1), fill=col, color=WHITE if col != GOLD else NIGHT, d=0.55, size=16)
    text(s, x + 1.0, 1.85, 2.7, 0.5, h, size=17, bold=True, font=HEAD)
    text(s, x + 0.3, 2.65, 3.35, 3.4, [[("•  ", {"bold": True, "color": col}), (it, {})] for it in items], size=16, spacing=12)
footer(s)
notes(s, "Everything planned works and is tested. Main problems: penalty shoot-outs inflated the goal counts, so the "
         "view excludes period 5; macOS AirPlay uses port 5000; players jumped in the replay, so movement is now "
         "speed-limited; debug mode would be dangerous on a public link, so it is off by default. Limitations: event "
         "data has positions only at actions, there are no user accounts yet, and the AI model is small.")

# ------------------------------------------------------------------ 13 thanks
s = new(dark=True)
text(s, 0.8, 2.2, 11.7, 1.2, "Thank you", size=64, bold=True, font=HEAD, color=WHITE)
text(s, 0.8, 1.5, 11.7, 0.6, "ABAY · ZAKIR", size=16, bold=True, color=GOLD)
text(s, 0.8, 3.5, 11.7, 0.6, "Questions about the database, the backend or any file in the repository", size=22, color=NEON)
text(s, 0.8, 4.6, 11.7, 1.2, ["Repository: https://github.com/abai123123/football-ai",
                              "Docs: README.md · docs/TECHNICAL.md · docs/TEST_RESULTS.md"], size=16,
     color=RGBColor(0x9F, 0xB3, 0xC8))
notes(s, "Thank you. We are ready for questions; we can open any file of the repository.")

prs.core_properties.author = "Abay, Zakir"
prs.core_properties.title = "PitchLab — Defense slides"
prs.save(OUT)
print(OUT)
