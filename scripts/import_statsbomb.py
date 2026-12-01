"""Import real match data from StatsBomb Open Data into PostgreSQL.

Source: https://github.com/statsbomb/open-data (free for non-commercial use)

Usage:
    python scripts/import_statsbomb.py                       # FIFA World Cup 2022
    python scripts/import_statsbomb.py --competition 55 --season 282   # UEFA Euro 2024
    python scripts/import_statsbomb.py --limit 4             # only first 4 matches
"""
import argparse
import json
import os
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import psycopg2
from psycopg2.extras import Json, execute_values

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from db import DB  # noqa: E402  (reads .env)

BASE = os.getenv("STATSBOMB_URL",
                 "https://raw.githubusercontent.com/statsbomb/open-data/master/data")

# Kit colours (primary, secondary) for national teams
COLORS = {
    "Argentina": ("#75aadb", "#ffffff"), "France": ("#1f2a5c", "#e0e5ef"),
    "Brazil": ("#ffdf00", "#009b3a"), "England": ("#f4f4f4", "#1d2f6f"),
    "Spain": ("#c60b1e", "#ffc400"), "Germany": ("#f4f4f4", "#111111"),
    "Portugal": ("#a6192e", "#006600"), "Netherlands": ("#ff6200", "#1b2a5b"),
    "Belgium": ("#c8102e", "#f2c200"), "Croatia": ("#e01b22", "#ffffff"),
    "Morocco": ("#c1272d", "#006233"), "Japan": ("#1b3f8b", "#ffffff"),
    "South Korea": ("#cd2e3a", "#1b1b1b"), "Korea Republic": ("#cd2e3a", "#1b1b1b"),
    "United States": ("#f4f4f4", "#0a3161"), "Mexico": ("#006847", "#ce1126"),
    "Senegal": ("#f4f4f4", "#00853f"), "Canada": ("#d80621", "#ffffff"),
    "Australia": ("#ffcd00", "#00843d"), "Poland": ("#f4f4f4", "#dc143c"),
    "Switzerland": ("#d52b1e", "#ffffff"), "Serbia": ("#c6363c", "#0c4076"),
    "Cameroon": ("#007a5e", "#ce1126"), "Ghana": ("#f4f4f4", "#006b3f"),
    "Uruguay": ("#5cbfeb", "#111111"), "Denmark": ("#c8102e", "#ffffff"),
    "Tunisia": ("#e70013", "#ffffff"), "Saudi Arabia": ("#f4f4f4", "#006c35"),
    "Iran": ("#f4f4f4", "#da0000"), "Qatar": ("#8a1538", "#ffffff"),
    "Ecuador": ("#ffd100", "#034ea2"), "Wales": ("#c8102e", "#00ad36"),
    "Costa Rica": ("#ce1126", "#002b7f"), "Italy": ("#0064aa", "#ffffff"),
    "Scotland": ("#0b2a5b", "#ffffff"), "Hungary": ("#ce2939", "#477050"),
    "Austria": ("#ed2939", "#ffffff"), "Slovenia": ("#f4f4f4", "#005da4"),
    "Slovakia": ("#0b4ea2", "#ffffff"), "Romania": ("#fcd116", "#002b7f"),
    "Ukraine": ("#ffd700", "#0057b7"), "Turkey": ("#e30a17", "#ffffff"),
    "Georgia": ("#f4f4f4", "#da291c"), "Czech Republic": ("#d7141a", "#11457e"),
    "Albania": ("#e41e20", "#111111"),
}


def fetch(path, retries=3):
    for attempt in range(retries):
        try:
            with urllib.request.urlopen(f"{BASE}/{path}", timeout=60) as r:
                return json.loads(r.read())
        except Exception:
            if attempt == retries - 1:
                raise
            time.sleep(2)


def clock(t):
    # "41:20" -> 41.33 minutes
    m, s = t.split(":")
    return int(m) + int(s) / 60


def seconds(ts):
    h, m, s = ts.split(":")
    return int(h) * 3600 + int(m) * 60 + float(s)


def formation_name(f):
    return "-".join(str(f))


def name_of(obj):
    return obj["name"] if obj else None


def upsert_team(cur, team_id, name):
    c1, c2 = COLORS.get(name, ("#3cf2a0", "#ffffff"))
    cur.execute("""INSERT INTO teams (team_id, name, color_primary, color_secondary)
                   VALUES (%s, %s, %s, %s) ON CONFLICT (team_id) DO NOTHING""",
                (team_id, name, c1, c2))


def event_row(match_id, e, extra_players):
    t = e["type"]["name"]
    sub = outcome = None
    end = [None, None, None]
    recipient = xg = None
    details = {}
    block = {"Pass": "pass", "Shot": "shot", "Carry": "carry", "Dribble": "dribble",
             "Duel": "duel", "Interception": "interception", "Goal Keeper": "goalkeeper",
             "Clearance": "clearance", "Foul Committed": "foul_committed",
             "Ball Receipt*": "ball_receipt", "50/50": "50_50", "Substitution": "substitution",
             "Bad Behaviour": "bad_behaviour"}.get(t)
    b = e.get(block, {}) if block else {}
    if b:
        sub = name_of(b.get("type"))
        outcome = name_of(b.get("outcome"))
        if "end_location" in b:
            loc = b["end_location"]
            end = [loc[0], loc[1], loc[2] if len(loc) > 2 else None]
        if "body_part" in b:
            details["body_part"] = b["body_part"]["name"]
        if "technique" in b:
            details["technique"] = b["technique"]["name"]
        if "card" in b:
            details["card"] = b["card"]["name"]
    if t == "Pass":
        recipient = b.get("recipient", {}).get("id")
        details["height"] = name_of(b.get("height"))
        details["length"] = round(b.get("length", 0), 1)
        for k in ("cross", "through_ball", "switch", "shot_assist", "goal_assist", "cut_back"):
            if b.get(k):
                details[k] = True
    elif t == "Shot":
        xg = b.get("statsbomb_xg")
        details["first_time"] = bool(b.get("first_time"))
        if b.get("key_pass_id"):
            details["key_pass_id"] = b["key_pass_id"]
    elif t == "Substitution":
        recipient = b.get("replacement", {}).get("id")
        if recipient:
            extra_players[recipient] = b["replacement"]["name"]
    if t == "Pass" and recipient:
        extra_players.setdefault(recipient, b["recipient"]["name"])
    player = e.get("player")
    if player:
        extra_players.setdefault(player["id"], player["name"])
    loc = e.get("location") or [None, None]
    return (e["id"], match_id, e["index"], e["period"], e["minute"], e["second"],
            seconds(e["timestamp"]), e.get("duration"), t, sub, outcome, e["team"]["id"],
            player["id"] if player else None, (e.get("position") or {}).get("id"),
            e.get("possession"), (e.get("possession_team") or {}).get("id"),
            name_of(e.get("play_pattern")), bool(e.get("under_pressure")),
            loc[0], loc[1], end[0], end[1], end[2], recipient, xg,
            Json(details) if details else None)


def import_match(conn, m, lineups, events):
    mid = m["match_id"]
    cur = conn.cursor()
    home, away = m["home_team"], m["away_team"]
    upsert_team(cur, home["home_team_id"], home["home_team_name"])
    upsert_team(cur, away["away_team_id"], away["away_team_name"])

    def manager(t):
        ms = t.get("managers") or []
        return ms[0].get("nickname") or ms[0]["name"] if ms else None

    cur.execute("""
        INSERT INTO matches (match_id, competition_id, season_id, match_date, kick_off, stage,
                             home_team_id, away_team_id, home_score, away_score, stadium, referee,
                             home_manager, away_manager, events_loaded)
        VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,FALSE)
        ON CONFLICT (match_id) DO UPDATE SET home_score = EXCLUDED.home_score,
                                             away_score = EXCLUDED.away_score""",
        (mid, m["competition"]["competition_id"], m["season"]["season_id"], m["match_date"],
         m.get("kick_off"), m["competition_stage"]["name"], home["home_team_id"],
         away["away_team_id"], m["home_score"], m["away_score"],
         name_of(m.get("stadium")), name_of(m.get("referee")), manager(home), manager(away)))

    # clean old data of this match (re-import)
    cur.execute("DELETE FROM events WHERE match_id = %s", (mid,))
    cur.execute("DELETE FROM formations WHERE match_id = %s", (mid,))
    cur.execute("DELETE FROM lineups WHERE match_id = %s", (mid,))

    last = events[-1]
    match_end = last["minute"] + last["second"] / 60

    players, lineup_rows = {}, []
    for team in lineups:
        for p in team["lineup"]:
            players[p["player_id"]] = (p["player_name"], p.get("player_nickname"),
                                       (p.get("country") or {}).get("name"))
            pos = p.get("positions") or []
            minutes = sum((clock(x["to"]) if x.get("to") else match_end) - clock(x["from"])
                          for x in pos)
            cards = [c["card_type"] for c in p.get("cards", [])]
            lineup_rows.append((
                mid, p["player_id"], team["team_id"], p.get("jersey_number"),
                pos[0]["position_id"] if pos else None, pos[0]["position"] if pos else None,
                bool(pos) and pos[0]["start_reason"] == "Starting XI",
                max(0, round(minutes)),
                sum(c == "Yellow Card" for c in cards),
                sum(c in ("Red Card", "Second Yellow") for c in cards)))

    extra = {}
    rows, frames, shapes = [], [], []
    for e in events:
        t = e["type"]["name"]
        if t in ("Starting XI", "Tactical Shift"):
            shapes.append(e)
            continue
        rows.append(event_row(mid, e, extra))
        for f in (e.get("shot") or {}).get("freeze_frame", []):
            extra.setdefault(f["player"]["id"], f["player"]["name"])
            frames.append((e["id"], f["player"]["id"], f["position"]["id"], f["teammate"],
                           f["location"][0], f["location"][1]))

    for pid, name in extra.items():
        players.setdefault(pid, (name, None, None))
    execute_values(cur, """INSERT INTO players (player_id, name, nickname, country) VALUES %s
                           ON CONFLICT (player_id) DO UPDATE
                           SET nickname = COALESCE(EXCLUDED.nickname, players.nickname),
                               country  = COALESCE(EXCLUDED.country,  players.country)""",
                   [(k, *v) for k, v in players.items()])
    execute_values(cur, """INSERT INTO lineups (match_id, player_id, team_id, jersey_number,
                           position_id, position, is_starter, minutes_played, yellow_cards, red_cards)
                           VALUES %s""", lineup_rows)
    for e in shapes:
        tac = e["tactics"]
        cur.execute("""INSERT INTO formations (match_id, team_id, period, minute, formation, kind)
                       VALUES (%s,%s,%s,%s,%s,%s) RETURNING formation_id""",
                    (mid, e["team"]["id"], e["period"], e["minute"],
                     formation_name(tac["formation"]), e["type"]["name"]))
        fid = cur.fetchone()[0]
        execute_values(cur, """INSERT INTO formation_positions VALUES %s
                               ON CONFLICT DO NOTHING""",
                       [(fid, p["player"]["id"], p["position"]["id"], p.get("jersey_number"))
                        for p in tac["lineup"]])
    execute_values(cur, """INSERT INTO events (event_id, match_id, idx, period, minute, second, ts,
                           duration, type, subtype, outcome, team_id, player_id, position_id,
                           possession, possession_team_id, play_pattern, under_pressure,
                           x, y, end_x, end_y, end_z, recipient_id, xg, details) VALUES %s""",
                   rows, page_size=2000)
    execute_values(cur, "INSERT INTO freeze_frames VALUES %s ON CONFLICT DO NOTHING", frames)
    cur.execute("UPDATE matches SET events_loaded = TRUE WHERE match_id = %s", (mid,))
    conn.commit()
    return len(rows)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--competition", type=int, default=43)
    ap.add_argument("--season", type=int, default=106)
    ap.add_argument("--limit", type=int, default=0)
    ap.add_argument("--force", action="store_true", help="re-import loaded matches")
    args = ap.parse_args()

    comps = fetch("competitions.json")
    comp = next((c for c in comps if c["competition_id"] == args.competition
                 and c["season_id"] == args.season), None)
    if not comp:
        sys.exit("Competition not found in StatsBomb Open Data")

    conn = psycopg2.connect(**DB)
    cur = conn.cursor()
    cur.execute("""INSERT INTO competitions VALUES (%s,%s,%s,%s,%s) ON CONFLICT DO NOTHING""",
                (args.competition, args.season, comp["competition_name"],
                 comp["season_name"], comp.get("country_name")))
    conn.commit()

    matches = sorted(fetch(f"matches/{args.competition}/{args.season}.json"),
                     key=lambda m: (m["match_date"], m.get("kick_off") or ""))
    if args.limit:
        matches = matches[:args.limit]
    if not args.force:
        cur.execute("SELECT match_id FROM matches WHERE events_loaded")
        done = {r[0] for r in cur.fetchall()}
        matches = [m for m in matches if m["match_id"] not in done]
    print(f"{comp['competition_name']} {comp['season_name']}: {len(matches)} matches to import")

    def download(m):
        mid = m["match_id"]
        return m, fetch(f"lineups/{mid}.json"), fetch(f"events/{mid}.json")

    with ThreadPoolExecutor(max_workers=6) as pool:
        for i, (m, lineups, events) in enumerate(pool.map(download, matches), 1):
            n = import_match(conn, m, lineups, events)
            print(f"[{i}/{len(matches)}] {m['home_team']['home_team_name']} "
                  f"{m['home_score']}-{m['away_score']} {m['away_team']['away_team_name']}"
                  f"  ({n} events)", flush=True)
    conn.close()
    print("Done.")


if __name__ == "__main__":
    main()
