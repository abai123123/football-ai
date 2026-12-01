"""Draw the documentation diagrams as SVG: ER diagram, architecture, request trace.

    python scripts/make_diagrams.py      -> docs/img/*.svg
"""
import os
from html import escape

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "docs", "img")
FONT = "font-family='Helvetica, Arial, sans-serif'"
INK, MUTED, LINE, PK, FK = "#0f172a", "#64748b", "#94a3b8", "#b45309", "#0f766e"


def svg(w, h, body, square=False):
    # square=True: centre the drawing on a square canvas (macOS QuickLook renders PNGs as squares)
    if square:
        pad = (w - h) / 2
        head = f"<svg xmlns='http://www.w3.org/2000/svg' width='{w}' height='{w}' viewBox='0 {-pad} {w} {w}' {FONT}>"
        bg = f"<rect x='0' y='{-pad}' width='{w}' height='{w}' fill='#ffffff'/>"
    else:
        head = f"<svg xmlns='http://www.w3.org/2000/svg' width='{w}' height='{h}' viewBox='0 0 {w} {h}' {FONT}>"
        bg = "<rect width='100%' height='100%' fill='#ffffff'/>"
    return (head + bg +
            "<defs><marker id='arr' viewBox='0 0 10 10' refX='9' refY='5' markerWidth='8' markerHeight='8' orient='auto-start-reverse'>"
            f"<path d='M0,0 L10,5 L0,10 z' fill='{LINE}'/></marker>"
            "<marker id='arrd' viewBox='0 0 10 10' refX='9' refY='5' markerWidth='8' markerHeight='8' orient='auto-start-reverse'>"
            f"<path d='M0,0 L10,5 L0,10 z' fill='{INK}'/></marker></defs>{body}</svg>")


# ---------------------------------------------------------------- ER diagram
TABLES = {
    # name: (x, y, color, [(column, kind)])   kind: PK, FK, PK FK, '' ; width 230
    "competitions": (30, 40, "#e0f2fe", [("competition_id", "PK"), ("season_id", "PK"), ("name", ""), ("season_name", "")]),
    "teams": (30, 260, "#e0f2fe", [("team_id", "PK"), ("name UNIQUE", ""), ("color_primary CHECK", ""), ("color_secondary", "")]),
    "players": (30, 500, "#e0f2fe", [("player_id", "PK"), ("name", ""), ("nickname", ""), ("country", "")]),
    "matches": (330, 40, "#dcfce7", [("match_id", "PK"), ("competition_id, season_id", "FK"), ("home_team_id", "FK"),
                                     ("away_team_id", "FK"), ("match_date, stage", ""), ("home_score, away_score CHECK ≥0", ""),
                                     ("events_loaded", "")]),
    "lineups": (330, 330, "#dcfce7", [("match_id", "PK FK"), ("player_id", "PK FK"), ("team_id", "FK"), ("position_id CHECK 1–25", ""),
                                      ("is_starter, minutes_played", ""), ("yellow_cards, red_cards", "")]),
    "formations": (630, 40, "#fef9c3", [("formation_id", "PK"), ("match_id", "FK"), ("team_id", "FK"), ("formation, minute", ""),
                                        ("kind CHECK", "")]),
    "formation_positions": (630, 270, "#fef9c3", [("formation_id", "PK FK"), ("player_id", "PK FK"), ("position_id", ""), ("jersey_number", "")]),
    "events": (930, 40, "#fee2e2", [("event_id UUID", "PK"), ("match_id", "FK"), ("team_id", "FK"), ("player_id", "FK"),
                                    ("recipient_id", "FK"), ("type, subtype, outcome", ""), ("x, y, end_x, end_y, end_z", ""),
                                    ("xg CHECK 0–1", ""), ("details JSONB", ""), ("UNIQUE (match_id, idx)", "")]),
    "freeze_frames": (930, 420, "#fee2e2", [("event_id", "PK FK"), ("player_id", "PK FK"), ("teammate", ""), ("x, y", "")]),
    "notes": (630, 500, "#ede9fe", [("note_id", "PK"), ("match_id", "FK"), ("player_id", "FK"), ("event_id", "FK"),
                                    ("title CHECK not empty", ""), ("tag CHECK", ""), ("created_at, updated_at", "")]),
    "ai_reports": (930, 620, "#ede9fe", [("report_id", "PK"), ("subject_type CHECK", ""), ("subject_key", ""), ("model", ""),
                                         ("content", ""), ("UNIQUE (type, key, model)", "")]),
    "player_match_stats (VIEW)": (330, 610, "#f1f5f9", [("match_id, player_id, team_id", ""), ("goals, xg, shots, passes …", ""),
                                                        ("GROUP BY over events", "")]),
}
W_T, ROW, HEAD = 250, 22, 30
LINKS = [  # (from table, to table, label)  arrow = many -> one
    ("matches", "competitions", "N:1"), ("matches", "teams", "N:1 ×2"), ("lineups", "matches", "N:1"),
    ("lineups", "players", "N:1"), ("formations", "matches", "N:1"), ("formation_positions", "formations", "N:1"),
    ("formation_positions", "players", "N:1"), ("events", "matches", "N:1"), ("events", "players", "N:1"),
    ("freeze_frames", "events", "N:1"), ("notes", "matches", "N:1 opt"), ("notes", "players", "N:1 opt"),
    ("notes", "events", "N:1 opt"), ("player_match_stats (VIEW)", "lineups", "reads events"),
]


def box(name):
    x, y, _, cols = TABLES[name]
    return x, y, W_T, HEAD + ROW * len(cols) + 8


def anchor(a, b):
    ax, ay, aw, ah = box(a)
    bx, by, bw, bh = box(b)
    acx, acy, bcx, bcy = ax + aw / 2, ay + ah / 2, bx + bw / 2, by + bh / 2
    if abs(acx - bcx) > 60:
        return (ax if bcx < acx else ax + aw, acy), (bx + bw if bcx < acx else bx, bcy)
    return (acx, ay if bcy < acy else ay + ah), (bcx, by + bh if bcy < acy else by)


def er():
    out = []
    for a, b, lab in LINKS:
        (x1, y1), (x2, y2) = anchor(a, b)
        mx = (x1 + x2) / 2
        dash = " stroke-dasharray='5 4'" if "opt" in lab or "VIEW" in a else ""
        out.append(f"<path d='M{x1},{y1} C{mx},{y1} {mx},{y2} {x2},{y2}' fill='none' stroke='{LINE}' stroke-width='1.6'{dash} marker-end='url(#arr)'/>")
        out.append(f"<text x='{mx}' y='{(y1 + y2) / 2 - 4}' font-size='11' fill='{MUTED}' text-anchor='middle'>{escape(lab)}</text>")
    for name, (x, y, color, cols) in TABLES.items():
        h = box(name)[3]
        out.append(f"<rect x='{x}' y='{y}' width='{W_T}' height='{h}' rx='10' fill='#fff' stroke='{LINE}' stroke-width='1.4'/>")
        out.append(f"<path d='M{x},{y + 10} a10,10 0 0 1 10,-10 h{W_T - 20} a10,10 0 0 1 10,10 v{HEAD - 10} h-{W_T} z' fill='{color}'/>")
        out.append(f"<text x='{x + 12}' y='{y + 20}' font-size='14' font-weight='700' fill='{INK}'>{escape(name)}</text>")
        for i, (c, kind) in enumerate(cols):
            cy = y + HEAD + 16 + i * ROW
            col = PK if "PK" in kind else FK if "FK" in kind else INK
            out.append(f"<text x='{x + 12}' y='{cy}' font-size='12' fill='{col}'>{escape(c)}</text>")
            if kind:
                out.append(f"<text x='{x + W_T - 10}' y='{cy}' font-size='10' font-weight='700' fill='{col}' text-anchor='end'>{kind}</text>")
    out.append(f"<text x='30' y='{830}' font-size='12' fill='{MUTED}'>PK = primary key · FK = foreign key · arrows point from the many side to the one side · dashed = optional link / view</text>")
    return svg(1210, 850, "".join(out))


# ---------------------------------------------------------------- architecture
def node(x, y, w, h, title, lines, color):
    s = f"<rect x='{x}' y='{y}' width='{w}' height='{h}' rx='14' fill='{color}' stroke='{LINE}' stroke-width='1.4'/>"
    s += f"<text x='{x + w / 2}' y='{y + 26}' font-size='15' font-weight='700' fill='{INK}' text-anchor='middle'>{escape(title)}</text>"
    for i, l in enumerate(lines):
        s += f"<text x='{x + w / 2}' y='{y + 48 + i * 18}' font-size='12' fill='{MUTED}' text-anchor='middle'>{escape(l)}</text>"
    return s


def arrow(x1, y1, x2, y2, text="", both=False):
    start = " marker-start='url(#arrd)'" if both else ""
    s = f"<line x1='{x1}' y1='{y1}' x2='{x2}' y2='{y2}' stroke='{INK}' stroke-width='1.6' marker-end='url(#arrd)'{start}/>"
    if text:
        s += f"<text x='{(x1 + x2) / 2 + 8}' y='{(y1 + y2) / 2 - 6}' font-size='12' fill='{INK}'>{escape(text)}</text>"
    return s


def architecture():
    b = []
    b.append(node(330, 20, 340, 120, "Browser (frontend)", ["templates/index.html · static/js/*.js", "Three.js 3D · SVG charts · themes", "fetch() → JSON / streamed text"], "#e0f2fe"))
    b.append(node(330, 220, 340, 150, "Flask backend (app.py)", ["routes, validation, error handling", "analysis.py · insights.py — analytics", "ai.py — prompts, cache, fallback", "db.py — psycopg2 connection pool"], "#dcfce7"))
    b.append(node(330, 450, 340, 110, "PostgreSQL · football_db", ["12 tables + view, FK / CHECK / UNIQUE", "234 266 events · 64 matches"], "#fee2e2"))
    b.append(node(760, 230, 220, 120, "Ollama (local AI)", ["qwen2.5:3b", "localhost:11434", "/api/generate (stream)"], "#ede9fe"))
    b.append(node(20, 450, 240, 110, "StatsBomb Open Data", ["JSON on GitHub", "events · lineups · freeze frames"], "#fef9c3"))
    b.append(node(20, 220, 240, 120, "Import script (ETL)", ["scripts/import_statsbomb.py", "1 transaction per match", "execute_values bulk insert"], "#fef9c3"))
    b.append(arrow(500, 140, 500, 220, "HTTP JSON (REST)", both=True))
    b.append(arrow(500, 370, 500, 450, "SQL (psycopg2)", both=True))
    b.append(arrow(670, 290, 760, 290, "", both=True))
    b.append(f"<text x='715' y='280' font-size='12' fill='{INK}' text-anchor='middle'>prompt</text>")
    b.append(arrow(140, 450, 140, 340, "download"))
    b.append(arrow(260, 300, 330, 470, ""))
    b.append(f"<text x='250' y='410' font-size='12' fill='{INK}'>INSERT</text>")
    b.append(node(760, 450, 220, 110, "Cloudflare tunnel (optional)", ["share.sh → public https link", "debug mode always off"], "#f1f5f9"))
    b.append(arrow(800, 450, 640, 370, ""))
    b.append(f"<text x='748' y='398' font-size='12' fill='{INK}'>HTTPS → localhost:5001</text>")
    return svg(1000, 590, "".join(b))


# ---------------------------------------------------------------- request trace
def trace():
    cols = [("User", 100), ("Frontend (match.js)", 310), ("Flask (app.py)", 540), ("PostgreSQL · notes", 780)]
    b = []
    for name, x in cols:
        b.append(f"<rect x='{x - 90}' y='20' width='180' height='40' rx='10' fill='#e0f2fe' stroke='{LINE}'/>")
        b.append(f"<text x='{x}' y='45' font-size='13' font-weight='700' text-anchor='middle' fill='{INK}'>{escape(name)}</text>")
        b.append(f"<line x1='{x}' y1='60' x2='{x}' y2='600' stroke='{LINE}' stroke-dasharray='4 4'/>")
    U, F, A, D = (c[1] for c in cols)
    steps = [
        (U, F, "1. writes a note, clicks «Сохранить»"),
        (F, A, "2. fetch POST /api/notes {title, body, tag, match_id}"),
        (A, A, "3. note_payload(): validate input"),
        (A, D, "4. INSERT INTO notes … RETURNING note_id"),
        (D, D, "5. CHECK + FK checked, COMMIT"),
        (D, A, "6. note_id  (bad FK → error → HTTP 400)"),
        (A, F, "7. 201 Created + JSON  (DB down → 503)"),
        (F, A, "8. GET /api/notes?match_id=…  →  SELECT … JOIN"),
        (A, F, "9. JSON list of notes"),
        (F, U, "10. note appears on the page (and in pgAdmin)"),
    ]
    for i, (a, c, t) in enumerate(steps):
        y = 90 + i * 50
        if a == c:
            b.append(f"<path d='M{a},{y} h40 v22 h-36' fill='none' stroke='{INK}' stroke-width='1.5' marker-end='url(#arrd)'/>")
            b.append(f"<text x='{a - 8}' y='{y + 15}' font-size='12' fill='{INK}' text-anchor='end'>{escape(t)}</text>")
        else:
            b.append(arrow(a, y + 12, c, y + 12))
            b.append(f"<text x='{(a + c) / 2}' y='{y + 4}' font-size='12' fill='{INK}' text-anchor='middle'>{escape(t)}</text>")
    return svg(900, 620, "".join(b))


SIZES = {}


def main():
    """Write docs/img/<name>.svg and a square copy for PNG conversion; print name and aspect."""
    os.makedirs(OUT, exist_ok=True)
    global svg
    plain = svg
    for name, fn in (("er-diagram", er), ("architecture", architecture), ("request-trace", trace)):
        with open(os.path.join(OUT, name + ".svg"), "w", encoding="utf-8") as f:
            f.write(fn())
        captured = {}

        def square_svg(w, h, body, square=False):
            captured["wh"] = (w, h)
            return plain(w, h, body, square=True)
        svg = square_svg
        sq = fn()
        svg = plain
        with open(os.path.join(OUT, name + ".square.svg"), "w", encoding="utf-8") as f:
            f.write(sq)
        w, h = captured["wh"]
        print(name, w, h)


if __name__ == "__main__":
    main()
