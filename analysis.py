"""Match, player and episode analysis built on top of the database.

Coordinates: StatsBomb pitch is 120 x 80 yards. In the `events` table the acting
team always attacks to the right. For a whole match we use one "match frame":
the home team attacks to the right, so away coordinates are mirrored.
"""
import math
import time
from statistics import median

from db import query, query_one

ON_BALL = ("Pass", "Carry", "Shot", "Dribble", "Ball Receipt*", "Ball Recovery",
           "Interception", "Clearance", "Block", "Miscontrol", "Dispossessed",
           "Duel", "Goal Keeper", "Foul Won", "50/50")
REPLAY_TYPES = ("Pass", "Carry", "Shot", "Dribble", "Ball Recovery", "Interception",
                "Clearance", "Goal Keeper", "Miscontrol", "Dispossessed", "Foul Committed",
                "Duel", "Block", "Own Goal Against", "Substitution")
YD = 0.9144  # yards -> metres

_cache = {}


def cached(key, ttl, fn):
    hit = _cache.get(key)
    if hit and time.time() - hit[0] < ttl:
        return hit[1]
    value = fn()
    _cache[key] = (time.time(), value)
    return value


def r1(v):
    return None if v is None else round(float(v), 1)


def r2(v):
    return None if v is None else round(float(v), 3)


# ---------------------------------------------------------------- competitions / matches
def competitions():
    return query("""
        SELECT c.competition_id, c.season_id, c.name, c.season_name,
               COUNT(m.match_id) FILTER (WHERE m.events_loaded) AS matches
        FROM competitions c
        LEFT JOIN matches m USING (competition_id, season_id)
        GROUP BY c.competition_id, c.season_id
        HAVING COUNT(m.match_id) FILTER (WHERE m.events_loaded) > 0
        ORDER BY c.season_name DESC, c.name""")


MATCH_SELECT = """
    SELECT m.match_id, m.competition_id, m.season_id, m.match_date, m.kick_off::text AS kick_off,
           m.stage, m.home_score, m.away_score, m.stadium, m.referee,
           m.home_manager, m.away_manager,
           h.team_id AS home_id, h.name AS home, h.color_primary AS home_color, h.color_secondary AS home_color2,
           a.team_id AS away_id, a.name AS away, a.color_primary AS away_color, a.color_secondary AS away_color2,
           c.name AS competition, c.season_name,
           (SELECT ROUND(SUM(xg)::numeric, 2) FROM events e
             WHERE e.match_id = m.match_id AND e.type = 'Shot' AND e.team_id = h.team_id AND e.period < 5) AS home_xg,
           (SELECT ROUND(SUM(xg)::numeric, 2) FROM events e
             WHERE e.match_id = m.match_id AND e.type = 'Shot' AND e.team_id = a.team_id AND e.period < 5) AS away_xg
    FROM matches m
    JOIN teams h ON h.team_id = m.home_team_id
    JOIN teams a ON a.team_id = m.away_team_id
    JOIN competitions c USING (competition_id, season_id)
"""


def fix_match(m):
    m["match_date"] = m["match_date"].isoformat()
    m["home_xg"] = float(m["home_xg"] or 0)
    m["away_xg"] = float(m["away_xg"] or 0)
    return m


def matches(comp, season):
    def load():
        rows = query(MATCH_SELECT + """
            WHERE m.competition_id = %s AND m.season_id = %s AND m.events_loaded
            ORDER BY m.match_date, m.kick_off""", (comp, season))
        return [fix_match(r) for r in rows]
    return cached(("matches", comp, season), 300, load)


def match(mid):
    m = query_one(MATCH_SELECT + " WHERE m.match_id = %s", (mid,))
    return fix_match(m) if m else None


def mirror(row, away_id, keys=(("x", "y"), ("end_x", "end_y"))):
    """Put an away-team event into the match frame (home attacks right)."""
    if row["team_id"] == away_id:
        for kx, ky in keys:
            if row.get(kx) is not None:
                row[kx] = 120 - row[kx]
            if row.get(ky) is not None:
                row[ky] = 80 - row[ky]
    return row


def team_stats(m):
    rows = query("""
        SELECT team_id,
               COUNT(*) FILTER (WHERE type = 'Shot' AND period < 5)                          AS shots,
               COUNT(*) FILTER (WHERE type = 'Shot' AND period < 5
                                  AND outcome IN ('Goal','Saved','Saved To Post'))           AS on_target,
               COALESCE(SUM(xg) FILTER (WHERE type = 'Shot' AND period < 5), 0)              AS xg,
               COUNT(*) FILTER (WHERE type = 'Pass')                                         AS passes,
               COUNT(*) FILTER (WHERE type = 'Pass' AND outcome IS NULL)                     AS passes_ok,
               COUNT(*) FILTER (WHERE type = 'Pressure')                                     AS pressures,
               COUNT(*) FILTER (WHERE type = 'Duel' AND subtype = 'Tackle')                  AS tackles,
               COUNT(*) FILTER (WHERE type = 'Interception')                                 AS interceptions,
               COUNT(*) FILTER (WHERE type = 'Foul Committed')                               AS fouls,
               COUNT(*) FILTER (WHERE type = 'Pass' AND subtype = 'Corner')                  AS corners,
               COUNT(*) FILTER (WHERE type = 'Dribble' AND outcome = 'Complete')             AS dribbles,
               COUNT(*) FILTER (WHERE type IN ('Dispossessed','Miscontrol','Error'))         AS losses
        FROM events WHERE match_id = %s GROUP BY team_id""", (m["match_id"],))
    poss = query("""SELECT possession_team_id AS team_id, SUM(COALESCE(duration, 0)) AS t
                    FROM events WHERE match_id = %s AND period < 5 GROUP BY 1""", (m["match_id"],))
    total = sum(float(p["t"]) for p in poss) or 1
    pmap = {p["team_id"]: float(p["t"]) / total * 100 for p in poss}
    out = {}
    for r in rows:
        side = "home" if r["team_id"] == m["home_id"] else "away"
        r["xg"] = r2(r["xg"])
        r["possession"] = round(pmap.get(r["team_id"], 50))
        r["pass_accuracy"] = round(100 * r["passes_ok"] / r["passes"]) if r["passes"] else 0
        out[side] = r
    return out


def lineups(m):
    rows = query("""
        SELECT l.player_id, l.team_id, l.jersey_number, l.position_id, l.position, l.is_starter,
               l.minutes_played, l.yellow_cards, l.red_cards,
               p.name, p.nickname,
               COALESCE(s.goals, 0) AS goals, COALESCE(s.xg, 0) AS xg, COALESCE(s.shots, 0) AS shots,
               COALESCE(s.passes, 0) AS passes, COALESCE(s.passes_completed, 0) AS passes_completed,
               COALESCE(s.key_passes, 0) AS key_passes, COALESCE(s.assists, 0) AS assists,
               COALESCE(s.tackles, 0) AS tackles, COALESCE(s.interceptions, 0) AS interceptions,
               COALESCE(s.ball_losses, 0) AS ball_losses, COALESCE(s.saves, 0) AS saves
        FROM lineups l
        JOIN players p USING (player_id)
        LEFT JOIN player_match_stats s ON s.match_id = l.match_id AND s.player_id = l.player_id
        WHERE l.match_id = %s AND l.minutes_played > 0
        ORDER BY l.is_starter DESC, l.position_id NULLS LAST, l.jersey_number""", (m["match_id"],))
    for r in rows:
        r["xg"] = r2(r["xg"])
        r["rating"] = rating(r)
    return {
        "home": [r for r in rows if r["team_id"] == m["home_id"]],
        "away": [r for r in rows if r["team_id"] == m["away_id"]],
    }


def rating(r):
    """Simple 0-10 match rating from the event numbers."""
    s = 6.0
    s += r["goals"] * 1.0 + r.get("assists", 0) * 0.7 + float(r["xg"] or 0) * 0.8
    s += r["key_passes"] * 0.25 + (r["tackles"] + r["interceptions"]) * 0.15
    s += r.get("saves", 0) * 0.3
    if r["passes"]:
        s += (r["passes_completed"] / r["passes"] - 0.8) * 2
    s -= r["ball_losses"] * 0.12
    s -= r["yellow_cards"] * 0.3 + r["red_cards"] * 1.5
    return round(max(3.0, min(10.0, s)), 1)


def formations(m):
    rows = query("""
        SELECT f.formation_id, f.team_id, f.period, f.minute, f.formation, f.kind,
               fp.player_id, fp.position_id, fp.jersey_number, p.name, p.nickname
        FROM formations f
        JOIN formation_positions fp USING (formation_id)
        JOIN players p USING (player_id)
        WHERE f.match_id = %s ORDER BY f.period, f.minute, f.formation_id""", (m["match_id"],))
    out = {"home": [], "away": []}
    seen = {}
    for r in rows:
        side = "home" if r["team_id"] == m["home_id"] else "away"
        f = seen.get(r["formation_id"])
        if not f:
            f = {"formation": r["formation"], "kind": r["kind"], "period": r["period"],
                 "minute": r["minute"], "players": []}
            seen[r["formation_id"]] = f
            out[side].append(f)
        f["players"].append({"player_id": r["player_id"], "position_id": r["position_id"],
                             "jersey": r["jersey_number"], "name": r["nickname"] or r["name"]})
    return out


def shots(m):
    rows = query("""
        SELECT e.event_id::text AS id, e.period, e.minute, e.second, e.team_id, e.player_id,
               COALESCE(p.nickname, p.name) AS player, e.x, e.y, e.end_x, e.end_y, e.end_z,
               e.xg, e.outcome, e.subtype, e.details->>'body_part' AS body_part
        FROM events e JOIN players p USING (player_id)
        WHERE e.match_id = %s AND e.type = 'Shot' AND e.period < 5
        ORDER BY e.period, e.idx""", (m["match_id"],))
    for r in rows:
        r["xg"] = r2(r["xg"])
        r["side"] = "home" if r["team_id"] == m["home_id"] else "away"
        mirror(r, m["away_id"])
    return rows


def match_full(mid):
    m = match(mid)
    if not m:
        return None
    return {"match": m, "stats": team_stats(m), "lineups": lineups(m),
            "formations": formations(m), "shots": shots(m)}


# ---------------------------------------------------------------- tactics
def tactics(mid):
    m = match(mid)
    if not m:
        return None
    avg = query(f"""
        SELECT e.player_id, e.team_id, AVG(e.x) AS x, AVG(e.y) AS y, COUNT(*) AS n
        FROM events e
        JOIN lineups l ON l.match_id = e.match_id AND l.player_id = e.player_id
        WHERE e.match_id = %s AND e.x IS NOT NULL AND e.type IN %s
        GROUP BY e.player_id, e.team_id""", (mid, ON_BALL))
    for a in avg:
        mirror(a, m["away_id"])
        a["x"], a["y"] = r1(a["x"]), r1(a["y"])
        a["side"] = "home" if a["team_id"] == m["home_id"] else "away"

    net = query("""
        SELECT team_id, player_id AS a, recipient_id AS b, COUNT(*) AS n
        FROM events
        WHERE match_id = %s AND type = 'Pass' AND outcome IS NULL AND recipient_id IS NOT NULL
          AND period < 5
        GROUP BY team_id, player_id, recipient_id HAVING COUNT(*) >= 3""", (mid,))
    for n in net:
        n["side"] = "home" if n["team_id"] == m["home_id"] else "away"

    heat = {}
    for side, tid in (("home", m["home_id"]), ("away", m["away_id"])):
        rows = query(f"""
            SELECT LEAST(FLOOR(x / 5), 23)::int AS bx, LEAST(FLOOR(y / 5), 15)::int AS by, COUNT(*) AS n
            FROM events WHERE match_id = %s AND team_id = %s AND x IS NOT NULL AND type IN %s
            GROUP BY 1, 2""", (mid, tid, ON_BALL))
        grid = [[0] * 24 for _ in range(16)]
        for r in rows:
            bx, by = r["bx"], r["by"]
            if side == "away":
                bx, by = 23 - bx, 15 - by
            grid[by][bx] = r["n"]
        heat[side] = grid
    return {"average": avg, "network": net, "heat": heat}


# ---------------------------------------------------------------- replay
def replay(mid):
    m = match(mid)
    if not m:
        return None
    rows = query(f"""
        SELECT e.period, e.ts, e.duration, e.type, e.subtype, e.outcome, e.team_id, e.player_id,
               e.recipient_id, e.x, e.y, e.end_x, e.end_y, e.end_z, e.xg,
               e.details->>'height' AS height, e.minute, e.second
        FROM events e
        WHERE e.match_id = %s AND e.period < 5 AND e.type IN %s
          AND (e.x IS NOT NULL OR e.type IN ('Own Goal Against', 'Substitution'))
        ORDER BY e.period, e.idx""", (mid, REPLAY_TYPES))
    out = []
    for r in rows:
        mirror(r, m["away_id"])
        out.append([
            r["period"], round(r["ts"], 2), round(r["duration"] or 0, 2), r["type"], r["subtype"],
            r["outcome"], 0 if r["team_id"] == m["home_id"] else 1, r["player_id"], r["recipient_id"],
            r1(r["x"]), r1(r["y"]), r1(r["end_x"]), r1(r["end_y"]), r1(r["end_z"]),
            r2(r["xg"]), r["height"], r["minute"], r["second"]])
    periods = query("""SELECT period, MAX(ts) AS len FROM events
                       WHERE match_id = %s AND period < 5 GROUP BY period ORDER BY period""", (mid,))
    return {"fields": ["period", "t", "dur", "type", "subtype", "outcome", "side", "player",
                       "recipient", "x", "y", "ex", "ey", "ez", "xg", "height", "minute", "second"],
            "events": out,
            "periods": [{"period": p["period"], "length": round(p["len"])} for p in periods]}


# ---------------------------------------------------------------- episodes
ERROR_TYPES = ("Dispossessed", "Miscontrol", "Error")


def episodes(mid):
    m = match(mid)
    if not m:
        return None
    shots_ = query("""
        SELECT e.event_id::text AS id, e.idx, e.period, e.minute, e.second, e.ts, e.team_id,
               e.player_id, COALESCE(p.nickname, p.name) AS player, e.xg, e.outcome, e.subtype,
               e.possession
        FROM events e JOIN players p USING (player_id)
        WHERE e.match_id = %s AND e.type = 'Shot' AND e.period < 5
        ORDER BY e.period, e.idx""", (mid,))
    errors = query(f"""
        SELECT e.event_id::text AS id, e.idx, e.period, e.ts, e.team_id, e.player_id, e.type,
               e.outcome, e.x, COALESCE(p.nickname, p.name) AS player
        FROM events e JOIN players p USING (player_id)
        WHERE e.match_id = %s AND e.period < 5 AND e.x IS NOT NULL
          AND (e.type IN %s OR (e.type = 'Pass' AND e.outcome IN ('Incomplete', 'Out')))
        ORDER BY e.period, e.idx""", (mid, ERROR_TYPES))
    own_goals = query("""
        SELECT e.event_id::text AS id, e.period, e.minute, e.team_id, COALESCE(p.nickname, p.name) AS player
        FROM events e LEFT JOIN players p USING (player_id)
        WHERE e.match_id = %s AND e.type = 'Own Goal Against'""", (mid,))

    out = []
    for s in shots_:
        side = "home" if s["team_id"] == m["home_id"] else "away"
        kind = None
        if s["outcome"] == "Goal":
            kind = "goal"
        elif (s["xg"] or 0) >= 0.2:
            kind = "chance"
        # a mistake by the defending team in its own half shortly before the shot
        err = None
        for e in reversed(errors):
            if e["period"] != s["period"] or e["idx"] >= s["idx"]:
                continue
            if s["ts"] - e["ts"] > 20:
                break
            if e["team_id"] != s["team_id"] and e["x"] < 60:
                err = e
                break
        if err and not kind:
            # count a mistake only if it gave the opponent a real chance
            need = 0.04 if err["type"] in ERROR_TYPES else 0.09
            if (s["xg"] or 0) >= need:
                kind = "error"
            else:
                err = None
        if not kind:
            continue
        ep = {"id": s["id"], "kind": kind, "side": side, "period": s["period"],
              "minute": s["minute"], "second": s["second"], "player": s["player"],
              "player_id": s["player_id"], "xg": r2(s["xg"]), "outcome": s["outcome"],
              "subtype": s["subtype"], "error": None}
        if err:
            ep["error"] = {"player": err["player"], "player_id": err["player_id"],
                           "type": err["type"], "outcome": err["outcome"]}
        out.append(ep)
    for g in own_goals:
        out.append({"id": g["id"], "kind": "own_goal",
                    "side": "away" if g["team_id"] == m["home_id"] else "home",
                    "period": g["period"], "minute": g["minute"], "second": 0,
                    "player": g["player"], "xg": None, "outcome": "Own Goal", "error": None})
    out.sort(key=lambda e: (e["period"], e["minute"], e["second"]))
    return out


def dist(a, b):
    return math.hypot(a[0] - b[0], a[1] - b[1])


def goal_angle(x, y):
    a = math.atan2(36 - y, 120 - x)
    b = math.atan2(44 - y, 120 - x)
    return abs(b - a)


def in_triangle(p, a, b, c):
    def sign(p1, p2, p3):
        return (p1[0] - p3[0]) * (p2[1] - p3[1]) - (p2[0] - p3[0]) * (p1[1] - p3[1])
    d1, d2, d3 = sign(p, a, b), sign(p, b, c), sign(p, c, a)
    neg = d1 < 0 or d2 < 0 or d3 < 0
    pos = d1 > 0 or d2 > 0 or d3 > 0
    return not (neg and pos)


def seg_dist(p, a, b):
    ax, ay = b[0] - a[0], b[1] - a[1]
    L = ax * ax + ay * ay
    if L == 0:
        return dist(p, a)
    t = max(0, min(1, ((p[0] - a[0]) * ax + (p[1] - a[1]) * ay) / L))
    return dist(p, (a[0] + t * ax, a[1] + t * ay))


def location_xg(pos, defenders):
    """Rough chance quality from a spot: angle and distance to goal, minus blockers."""
    x, y = pos
    if x >= 120:
        return 0.0
    d = dist(pos, (120, 40))
    logit = -1.1 + 1.9 * goal_angle(x, y) - 0.075 * d
    p = 1 / (1 + math.exp(-logit))
    blockers = sum(1 for q in defenders if in_triangle(q, pos, (120, 36), (120, 44)))
    return p * (0.65 ** blockers)


def m_(yards):
    return round(yards * YD, 1)


def episode(event_id):
    shot = query_one("""
        SELECT e.event_id::text AS id, e.match_id, e.idx, e.period, e.minute, e.second, e.ts,
               e.team_id, e.player_id, COALESCE(p.nickname, p.name) AS player, e.position_id,
               e.x, e.y, e.end_x, e.end_y, e.end_z, e.xg, e.outcome, e.subtype, e.possession,
               e.details, e.type
        FROM events e LEFT JOIN players p USING (player_id)
        WHERE e.event_id = %s""", (event_id,))
    if not shot:
        return None
    m = match(shot["match_id"])
    att_id = shot["team_id"]
    def_id = m["away_id"] if att_id == m["home_id"] else m["home_id"]
    side = "home" if att_id == m["home_id"] else "away"

    # the attack that led to the shot (same possession), in the attacking team's frame
    chain = query(f"""
        SELECT e.type, e.subtype, e.outcome, e.team_id, e.player_id, COALESCE(p.nickname, p.name) AS player,
               e.recipient_id, COALESCE(r.nickname, r.name) AS recipient,
               e.x, e.y, e.end_x, e.end_y, e.end_z, e.ts, e.duration, e.details->>'height' AS height,
               e.minute, e.second, e.under_pressure
        FROM events e LEFT JOIN players p USING (player_id)
        LEFT JOIN players r ON r.player_id = e.recipient_id
        WHERE e.match_id = %s AND e.period = %s AND e.idx <= %s AND e.idx > %s - 80
          AND e.ts >= %s - 25 AND e.x IS NOT NULL
          AND e.type IN ('Pass', 'Carry', 'Shot', 'Dribble', 'Ball Recovery', 'Interception',
                         'Miscontrol', 'Dispossessed', 'Clearance', 'Duel')
        ORDER BY e.idx""",
        (shot["match_id"], shot["period"], shot["idx"], shot["idx"], shot["ts"]))
    for c in chain:
        if c["team_id"] != att_id:  # mirror defending-team events into the attacking frame
            for kx, ky in (("x", "y"), ("end_x", "end_y")):
                if c[kx] is not None:
                    c[kx], c[ky] = 120 - c[kx], 80 - c[ky]
        c["team"] = "att" if c["team_id"] == att_id else "def"
    # start the story where the attacking team won the ball (last defending-team action before it)
    def lost_ball(c):  # the defending team gave the ball away here
        return c["team"] == "def" and (c["type"] in ("Dispossessed", "Miscontrol", "Error", "Clearance")
                                       or (c["type"] == "Pass" and c["outcome"] in ("Incomplete", "Out")))
    start = 0
    for i, c in enumerate(chain):
        if lost_ball(c):
            start = i
    chain = [c for c in chain[start:] if c["team"] == "att" or lost_ball(c)][-12:]

    frame = query("""
        SELECT f.player_id, COALESCE(p.nickname, p.name) AS name, f.position_id, f.teammate, f.x, f.y,
               l.jersey_number
        FROM freeze_frames f JOIN players p USING (player_id)
        LEFT JOIN lineups l ON l.player_id = f.player_id AND l.match_id = %s
        WHERE f.event_id = %s""", (shot["match_id"], event_id))

    # the mistake before the shot, if any
    err = query_one(f"""
        SELECT e.player_id, COALESCE(p.nickname, p.name) AS player, e.type, e.outcome, e.x, e.y,
               e.under_pressure, e.minute, e.second
        FROM events e JOIN players p USING (player_id)
        WHERE e.match_id = %s AND e.period = %s AND e.idx < %s AND e.ts >= %s - 20
          AND e.team_id = %s AND e.x < 60
          AND (e.type IN %s OR (e.type = 'Pass' AND e.outcome IN ('Incomplete', 'Out')))
        ORDER BY e.idx DESC LIMIT 1""",
        (shot["match_id"], shot["period"], shot["idx"], shot["ts"], def_id, ERROR_TYPES))

    advice, facts = analyse_frame(shot, frame, err)
    return {
        "id": event_id, "match": m, "side": side, "type": shot["type"],
        "shot": {k: shot[k] for k in ("player", "player_id", "x", "y", "end_x", "end_y", "end_z",
                                      "xg", "outcome", "subtype", "minute", "second", "period")},
        "attack_color": m["home_color"] if side == "home" else m["away_color"],
        "defend_color": m["away_color"] if side == "home" else m["home_color"],
        "attack_team": m["home"] if side == "home" else m["away"],
        "defend_team": m["away"] if side == "home" else m["home"],
        "chain": chain, "frame": frame, "advice": advice, "facts": facts,
        "error": err,
    }


ERROR_TEXT = {
    "Dispossessed": "Потерял мяч под давлением соперника",
    "Miscontrol": "Неудачно принял мяч",
    "Error": "Ошибка, после которой соперник сразу ударил",
    "Pass": "Неточный пас в своей половине поля",
}


def analyse_frame(shot, frame, err):
    """Rule-based advice for every player visible at the moment of the shot."""
    if shot["x"] is None:
        return [], {}
    s = (shot["x"], shot["y"])
    xg = float(shot["xg"] or 0)
    goal = shot["outcome"] == "Goal"
    mates = [f for f in frame if f["teammate"]]
    opps = [f for f in frame if not f["teammate"]]
    keeper = next((f for f in opps if f["position_id"] == 1), None)
    field_opps = [f for f in opps if f["position_id"] != 1]
    opp_pts = [(f["x"], f["y"]) for f in field_opps]
    advice = []
    facts = {"shot_xg": round(xg, 2), "outcome": shot["outcome"], "shooter": shot["player"],
             "distance_m": m_(dist(s, (120, 40)))}

    def add(f, team, status, text, target=None):
        advice.append({"player_id": f["player_id"], "name": f["name"], "team": team,
                       "position_id": f.get("position_id"), "jersey": f.get("jersey_number"),
                       "x": f["x"], "y": f["y"], "status": status, "text": text,
                       "target": [round(target[0], 1), round(target[1], 1)] if target else None})

    if shot.get("subtype") == "Penalty":
        shooter = {"player_id": shot["player_id"], "name": shot["player"], "x": s[0], "y": s[1],
                   "position_id": shot.get("position_id")}
        add(shooter, "att", "good" if goal else "bad",
            "Реализовал пенальти." if goal else "Не реализовал пенальти — шанс был ≈0.78 xG. Нужно бить в угол, а не по центру.")
        if keeper:
            add(keeper, "def", "warn" if goal else "good",
                "Пенальти: вратарь почти бессилен, можно только угадать угол." if goal else "Отразил пенальти — отличная игра!")
        for f in mates + field_opps:
            add(f, "att" if f["teammate"] else "def", "good", "Стоит за линией штрафной — до удара в эпизоде не участвует.")
        facts["note"] = "Пенальти: расстановка игроков не влияет на удар"
        facts.pop("distance_m", None)
        return advice, facts

    # ---- shooter: was a pass better?
    best, best_xg = None, 0
    for t in mates:
        p = (t["x"], t["y"])
        if seg_dist_any(opp_pts + ([(keeper["x"], keeper["y"])] if keeper else []), s, p) < 1.5:
            continue  # passing lane blocked
        others = [q for q in opp_pts if dist(q, p) < 12]
        v = location_xg(p, others) * 0.8
        if v > best_xg:
            best, best_xg = t, v
    shooter = {"player_id": shot["player_id"], "name": shot["player"], "x": s[0], "y": s[1],
               "position_id": shot.get("position_id")}
    if best and best_xg > max(xg * 1.6, xg + 0.08):
        add(shooter, "att", "warn" if goal else "bad",
            f"Пас на {best['name']} давал шанс ≈{best_xg:.2f} xG против {xg:.2f} у удара"
            + (" — гол забит, но риск был выше нужного." if goal else ". Лучше было отдать."),
            (best["x"], best["y"]))
        facts["better_pass_to"] = best["name"]
        facts["better_pass_xg"] = round(best_xg, 2)
    elif goal:
        add(shooter, "att", "good", "Правильное решение и точный удар — гол.")
    elif xg >= 0.3:
        add(shooter, "att", "warn",
            f"Отличный момент (xG {xg:.2f}): решение верное, но нужно было бить точнее — в дальний угол, низом.")
    elif xg < 0.06:
        add(shooter, "att", "warn",
            f"Удар с очень малым шансом (xG {xg:.2f}) — лучше было сохранить мяч и продолжить атаку.")
    else:
        add(shooter, "att", "good", f"Удар оправдан: лучшего варианта передачи не было (xG {xg:.2f}).")

    # ---- other attackers
    for t in mates:
        p = (t["x"], t["y"])
        near = min((dist(p, q) for q in opp_pts), default=99)
        in_box = t["x"] >= 102 and 18 <= t["y"] <= 62
        if best is t and "better_pass_to" in facts:
            add(t, "att", "good", "Был в лучшей позиции и ждал паса — правильно открылся.")
        elif in_box and near > 3:
            add(t, "att", "good", f"Свободен в штрафной ({m_(near)} м до защитника) — хорошее открывание.")
        elif in_box:
            add(t, "att", "warn", "В штрафной, но плотно опекаем — нужен рывок на ближнюю штангу, чтобы оторваться.",
                (min(t["x"] + 4, 116), 40 + (t["y"] - 40) * 0.5))
        elif t["x"] < 70 and (t["position_id"] or 0) >= 9:
            add(t, "att", "warn", f"Далеко от атаки ({m_(120 - t['x'])} м до ворот) — нужно подтянуться к штрафной на подбор.",
                (min(t["x"] + 18, 100), t["y"]))
        elif (t["position_id"] or 0) <= 8 and t["x"] < 75:
            add(t, "att", "good", "Страхует от контратаки — позиция верная.")
        else:
            add(t, "att", "good", "Поддерживает атаку в зоне подбора.")

    # ---- defenders
    if keeper:
        k = (keeper["x"], keeper["y"])
        d = dist(s, (120, 40))
        r = max(1.0, min(5.0, d * 0.12))
        ideal = (120 - (120 - s[0]) / d * r, 40 + (s[1] - 40) / d * r) if d else (119, 40)
        off = dist(k, ideal)
        facts["keeper_offset_m"] = m_(off)
        if off > 2.5:
            add(keeper, "def", "bad" if goal else "warn",
                f"Смещён на {m_(off)} м от биссектрисы угла — ворота открыты. Нужно встать на линию «мяч — центр ворот».", ideal)
        else:
            add(keeper, "def", "good", "Позиция вратаря правильная: стоит на биссектрисе угла.")

    blockers = [f for f in field_opps if in_triangle((f["x"], f["y"]), s, (120, 36), (120, 44))]
    facts["blockers"] = len(blockers)
    closest = min(field_opps, key=lambda f: dist((f["x"], f["y"]), s), default=None)
    done = set()
    if closest:
        d = dist((closest["x"], closest["y"]), s)
        facts["closest_defender_m"] = m_(d)
        to_goal = (120 - s[0], 40 - s[1])
        L = math.hypot(*to_goal) or 1
        block_spot = (s[0] + to_goal[0] / L * 1.5, s[1] + to_goal[1] / L * 1.5)
        if d > 3:
            add(closest, "def", "bad" if xg > 0.1 else "warn",
                f"Не закрыл удар: {m_(d)} м до бьющего. Нужно сократить дистанцию до 1–2 м и встать между мячом и воротами.",
                block_spot)
        else:
            add(closest, "def", "good", f"Плотно закрыл бьющего ({m_(d)} м).")
        done.add(closest["player_id"])

    # unmarked attackers in the box -> who should have marked them
    for t in mates:
        p = (t["x"], t["y"])
        if not (t["x"] >= 100 and 18 <= t["y"] <= 62):
            continue
        cand = [f for f in field_opps if f["player_id"] not in done]
        if not cand:
            break
        nearest = min(cand, key=lambda f: dist((f["x"], f["y"]), p))
        d = dist((nearest["x"], nearest["y"]), p)
        if d > 3.5:
            add(nearest, "def", "bad",
                f"Оставил без опеки {t['name']} в штрафной ({m_(d)} м). Нужно было держать его плотнее.",
                (t["x"] + 1.2, t["y"] + (40 - t["y"]) * 0.08))
            done.add(nearest["player_id"])

    for f in field_opps:
        if f["player_id"] in done:
            continue
        if f["x"] < s[0] - 20:
            add(f, "def", "warn", f"Не успел вернуться в оборону — отстаёт от мяча на {m_(s[0] - f['x'])} м.",
                (min(s[0] + 8, 114), 40 + (f["y"] - 40) * 0.5))
        elif f in blockers:
            add(f, "def", "good", "Перекрывает линию удара — правильно.")
        else:
            add(f, "def", "good", "Держит свою зону.")

    if not blockers and xg > 0.08:
        facts["note"] = "Никто из защитников не перекрыл линию удара"

    if err:
        text = ERROR_TEXT.get(err["type"], "Потеря мяча")
        if err["under_pressure"]:
            text += " под прессингом — нужно было сыграть в одно касание назад или выбить мяч."
        else:
            text += " без давления — нужно было сыграть проще, ближнему партнёру."
        ex, ey = 120 - err["x"], 80 - err["y"]  # mirror into the attacking frame
        existing = next((a for a in advice if a["player_id"] == err["player_id"]), None)
        if existing:
            # keep a positional problem if there was one, drop "all good" texts
            existing["text"] = text + (" " + existing["text"] if existing["status"] != "good" else "")
            existing["status"] = "bad"
        else:
            advice.append({"player_id": err["player_id"], "name": err["player"], "team": "def",
                           "position_id": None, "jersey": None, "x": round(ex, 1), "y": round(ey, 1),
                           "status": "bad", "text": text, "target": None, "ghost": True})
        facts["error"] = f"{err['player']}: {err['type']}"
    return advice, facts


def seg_dist_any(points, a, b):
    return min((seg_dist(p, a, b) for p in points), default=99)


# ---------------------------------------------------------------- players
STAT_COLS = ("goals", "xg", "shots", "shots_on_target", "assists", "key_passes", "passes",
             "passes_completed", "passes_into_box", "dribbles", "tackles", "interceptions",
             "pressures", "recoveries", "clearances", "ball_losses", "fouls", "saves", "touches")


def group_of(pos):
    if pos == 1:
        return "GK"
    if pos and pos <= 8:
        return "DF"
    if pos and (pos <= 16 or pos in (18, 19, 20)):
        return "MF"
    return "FW"


def players(comp, season):
    def load():
        sums = ", ".join(f"SUM(s.{c})::float AS {c}" for c in STAT_COLS)
        rows = query(f"""
            WITH l AS (
                SELECT l.player_id, MIN(l.team_id) AS team_id, COUNT(*) AS apps,
                       SUM(l.minutes_played) AS minutes,
                       MODE() WITHIN GROUP (ORDER BY l.position_id) AS position_id,
                       MODE() WITHIN GROUP (ORDER BY l.jersey_number) AS jersey
                FROM lineups l JOIN matches m USING (match_id)
                WHERE m.competition_id = %s AND m.season_id = %s AND l.minutes_played > 0
                GROUP BY l.player_id),
            s AS (
                SELECT s.player_id, {sums}
                FROM player_match_stats s JOIN matches m USING (match_id)
                WHERE m.competition_id = %s AND m.season_id = %s
                GROUP BY s.player_id)
            SELECT p.player_id, p.name, p.nickname, p.country, l.team_id, t.name AS team,
                   t.color_primary, t.color_secondary, l.apps, l.minutes, l.position_id, l.jersey,
                   s.*
            FROM l JOIN players p USING (player_id)
            JOIN teams t ON t.team_id = l.team_id
            LEFT JOIN s USING (player_id)""", (comp, season, comp, season))
        for r in rows:
            for c in STAT_COLS:
                r[c] = round(r[c] or 0, 2)
            r["group"] = group_of(r["position_id"])
        return rows
    return cached(("players", comp, season), 600, load)


RADAR = [("goals", "Голы"), ("xg", "xG"), ("shots", "Удары"), ("key_passes", "Ключевые пасы"),
         ("passes_completed", "Точные пасы"), ("passes_into_box", "Пасы в штрафную"),
         ("dribbles", "Обводки"), ("def_actions", "Отборы+перехваты"),
         ("pressures", "Прессинг"), ("recoveries", "Подборы")]


def per90(r, key):
    if key == "def_actions":
        v = r["tackles"] + r["interceptions"]
    else:
        v = r[key]
    return v / r["minutes"] * 90 if r["minutes"] else 0


def player(pid, comp=None, season=None):
    base = query_one("""
        SELECT m.competition_id, m.season_id FROM lineups l JOIN matches m USING (match_id)
        WHERE l.player_id = %s ORDER BY m.match_date DESC LIMIT 1""", (pid,))
    if not base:
        return None
    comp = comp or base["competition_id"]
    season = season or base["season_id"]
    allp = players(comp, season)
    me = next((p for p in allp if p["player_id"] == pid), None)
    if not me:
        return None
    peers = [p for p in allp if p["group"] == me["group"] and p["minutes"] >= 180] or [me]
    radar = []
    for key, label in RADAR:
        mine = per90(me, key)
        vals = sorted(per90(p, key) for p in peers)
        pct = 100 * sum(1 for v in vals if v <= mine) / len(vals)
        radar.append({"key": key, "label": label, "per90": round(mine, 2), "pct": round(pct)})

    games = query("""
        SELECT m.match_id, m.match_date, m.stage, m.home_score, m.away_score,
               h.name AS home, a.name AS away, l.team_id, m.home_team_id,
               l.minutes_played, l.position, l.jersey_number, l.is_starter, l.yellow_cards, l.red_cards,
               COALESCE(s.goals,0) goals, COALESCE(s.xg,0) xg, COALESCE(s.shots,0) shots,
               COALESCE(s.passes,0) passes, COALESCE(s.passes_completed,0) passes_completed,
               COALESCE(s.key_passes,0) key_passes, COALESCE(s.assists,0) assists,
               COALESCE(s.tackles,0) tackles, COALESCE(s.interceptions,0) interceptions,
               COALESCE(s.ball_losses,0) ball_losses, COALESCE(s.saves,0) saves
        FROM lineups l JOIN matches m USING (match_id)
        JOIN teams h ON h.team_id = m.home_team_id JOIN teams a ON a.team_id = m.away_team_id
        LEFT JOIN player_match_stats s ON s.match_id = l.match_id AND s.player_id = l.player_id
        WHERE l.player_id = %s AND m.competition_id = %s AND m.season_id = %s AND l.minutes_played > 0
        ORDER BY m.match_date""", (pid, comp, season))
    for g in games:
        g["match_date"] = g["match_date"].isoformat()
        g["xg"] = r2(g["xg"])
        g["rating"] = rating(g)

    heat = query(f"""
        SELECT LEAST(FLOOR(e.x / 5), 23)::int AS bx, LEAST(FLOOR(e.y / 5), 15)::int AS by, COUNT(*) AS n
        FROM events e JOIN matches m USING (match_id)
        WHERE e.player_id = %s AND m.competition_id = %s AND m.season_id = %s
          AND e.x IS NOT NULL AND e.type IN %s
        GROUP BY 1, 2""", (pid, comp, season, ON_BALL))
    grid = [[0] * 24 for _ in range(16)]
    for h in heat:
        grid[h["by"]][h["bx"]] = h["n"]

    shots_ = query("""
        SELECT e.x, e.y, e.end_x, e.end_y, e.end_z, e.xg, e.outcome, e.minute, e.match_id
        FROM events e JOIN matches m USING (match_id)
        WHERE e.player_id = %s AND m.competition_id = %s AND m.season_id = %s
          AND e.type = 'Shot' AND e.period < 5""", (pid, comp, season))
    for s in shots_:
        s["xg"] = r2(s["xg"])

    return {"player": me, "radar": radar, "games": games, "heat": grid, "shots": shots_,
            "peers": len(peers)}


# ---------------------------------------------------------------- home page
def summary(comp, season):
    def load():
        tot = query_one("""
            SELECT COUNT(*) AS matches FROM matches m
            WHERE m.competition_id = %s AND m.season_id = %s AND m.events_loaded""", (comp, season))
        ev = query_one("""
            SELECT COUNT(*) FILTER (WHERE e.type = 'Shot' AND e.period < 5) AS shots,
                   COUNT(*) FILTER (WHERE e.type = 'Pass') AS passes,
                   ROUND(SUM(e.xg) FILTER (WHERE e.period < 5)::numeric, 1) AS xg,
                   COUNT(*) AS events
            FROM events e JOIN matches m USING (match_id)
            WHERE m.competition_id = %s AND m.season_id = %s""", (comp, season))
        goals = query_one("""SELECT SUM(home_score + away_score) AS g FROM matches
                             WHERE competition_id = %s AND season_id = %s AND events_loaded""",
                          (comp, season))
        ps = players(comp, season)

        def top(key, n=6, cond=lambda p: True):
            return [p for p in sorted((p for p in ps if cond(p)), key=lambda p: -p[key])][:n]
        ms = matches(comp, season)
        final = next((x for x in ms if x["stage"] == "Final"), ms[-1] if ms else None)
        wild = sorted(ms, key=lambda x: -(x["home_score"] + x["away_score"] + x["home_xg"] + x["away_xg"]))[:4]
        return {
            "totals": {"matches": tot["matches"], "goals": int(goals["g"] or 0),
                       "shots": ev["shots"], "passes": ev["passes"], "xg": float(ev["xg"] or 0),
                       "events": ev["events"], "players": len(ps)},
            "top_scorers": top("goals"),
            "top_xg": top("xg"),
            "top_creators": top("key_passes"),
            "top_defenders": sorted(ps, key=lambda p: -(p["tackles"] + p["interceptions"]))[:6],
            "featured": final, "wild": wild,
        }
    return cached(("summary", comp, season), 600, load)
