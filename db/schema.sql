-- PitchLab database schema (PostgreSQL)
-- Real match data comes from StatsBomb Open Data (scripts/import_statsbomb.py).
-- Run:  psql -d football_db -f db/schema.sql

DROP VIEW  IF EXISTS player_match_stats CASCADE;
DROP TABLE IF EXISTS ai_reports, notes, freeze_frames, events, formation_positions,
                     formations, lineups, matches, players, teams, competitions,
                     -- tables of the first version of the project
                     match_teams, statistics, league_sponsors, leagues, sponsors, venues
                     CASCADE;

-- One competition season, e.g. FIFA World Cup 2022
CREATE TABLE competitions (
    competition_id INT NOT NULL,
    season_id      INT NOT NULL,
    name           VARCHAR(100) NOT NULL,
    season_name    VARCHAR(20)  NOT NULL,
    country        VARCHAR(60),
    PRIMARY KEY (competition_id, season_id)
);

CREATE TABLE teams (
    team_id         INT PRIMARY KEY,              -- StatsBomb id
    name            VARCHAR(100) NOT NULL UNIQUE,
    color_primary   CHAR(7) NOT NULL DEFAULT '#3cf2a0' CHECK (color_primary   ~ '^#[0-9a-fA-F]{6}$'),
    color_secondary CHAR(7) NOT NULL DEFAULT '#ffffff' CHECK (color_secondary ~ '^#[0-9a-fA-F]{6}$')
);

CREATE TABLE players (
    player_id INT PRIMARY KEY,                    -- StatsBomb id
    name      VARCHAR(120) NOT NULL,
    nickname  VARCHAR(120),
    country   VARCHAR(60)
);

CREATE TABLE matches (
    match_id       INT PRIMARY KEY,               -- StatsBomb id
    competition_id INT NOT NULL,
    season_id      INT NOT NULL,
    match_date     DATE NOT NULL,
    kick_off       TIME,
    stage          VARCHAR(40),
    home_team_id   INT NOT NULL REFERENCES teams(team_id),
    away_team_id   INT NOT NULL REFERENCES teams(team_id),
    home_score     SMALLINT NOT NULL CHECK (home_score >= 0),
    away_score     SMALLINT NOT NULL CHECK (away_score >= 0),
    stadium        VARCHAR(120),
    referee        VARCHAR(120),
    home_manager   VARCHAR(120),
    away_manager   VARCHAR(120),
    events_loaded  BOOLEAN NOT NULL DEFAULT FALSE,
    FOREIGN KEY (competition_id, season_id)
        REFERENCES competitions(competition_id, season_id) ON DELETE CASCADE,
    CHECK (home_team_id <> away_team_id)
);
CREATE INDEX ON matches (competition_id, season_id, match_date);

-- Who played in a match (match <-> player, many-to-many with extra data)
CREATE TABLE lineups (
    match_id       INT NOT NULL REFERENCES matches(match_id) ON DELETE CASCADE,
    player_id      INT NOT NULL REFERENCES players(player_id),
    team_id        INT NOT NULL REFERENCES teams(team_id),
    jersey_number  SMALLINT CHECK (jersey_number BETWEEN 0 AND 99),
    position_id    SMALLINT CHECK (position_id BETWEEN 1 AND 25),
    position       VARCHAR(40),
    is_starter     BOOLEAN NOT NULL DEFAULT FALSE,
    minutes_played SMALLINT NOT NULL DEFAULT 0 CHECK (minutes_played >= 0),
    yellow_cards   SMALLINT NOT NULL DEFAULT 0,
    red_cards      SMALLINT NOT NULL DEFAULT 0,
    PRIMARY KEY (match_id, player_id)
);
CREATE INDEX ON lineups (player_id);

-- Team shape: starting formation and every tactical change
CREATE TABLE formations (
    formation_id SERIAL PRIMARY KEY,
    match_id     INT NOT NULL REFERENCES matches(match_id) ON DELETE CASCADE,
    team_id      INT NOT NULL REFERENCES teams(team_id),
    period       SMALLINT NOT NULL,
    minute       SMALLINT NOT NULL,
    formation    VARCHAR(10) NOT NULL,          -- e.g. '4-3-3'
    kind         VARCHAR(20) NOT NULL CHECK (kind IN ('Starting XI', 'Tactical Shift'))
);
CREATE INDEX ON formations (match_id);

CREATE TABLE formation_positions (
    formation_id  INT NOT NULL REFERENCES formations(formation_id) ON DELETE CASCADE,
    player_id     INT NOT NULL REFERENCES players(player_id),
    position_id   SMALLINT NOT NULL CHECK (position_id BETWEEN 1 AND 25),
    jersey_number SMALLINT,
    PRIMARY KEY (formation_id, player_id)
);

-- Every on-ball action of a match. Coordinates: 120 x 80 pitch,
-- the acting team always attacks left -> right (x = 120 is the opponent goal).
CREATE TABLE events (
    event_id      UUID PRIMARY KEY,
    match_id      INT NOT NULL REFERENCES matches(match_id) ON DELETE CASCADE,
    idx           INT NOT NULL,
    period        SMALLINT NOT NULL,
    minute        SMALLINT NOT NULL,
    second        SMALLINT NOT NULL,
    ts            REAL NOT NULL,                -- seconds since the period started
    duration      REAL,
    type          VARCHAR(30) NOT NULL,
    subtype       VARCHAR(40),
    outcome       VARCHAR(40),
    team_id       INT NOT NULL REFERENCES teams(team_id),
    player_id     INT REFERENCES players(player_id),
    position_id   SMALLINT,
    possession    INT,
    possession_team_id INT REFERENCES teams(team_id),
    play_pattern  VARCHAR(30),
    under_pressure BOOLEAN NOT NULL DEFAULT FALSE,
    x REAL, y REAL,
    end_x REAL, end_y REAL, end_z REAL,
    recipient_id  INT REFERENCES players(player_id),
    xg            REAL CHECK (xg BETWEEN 0 AND 1),
    details       JSONB,                        -- body part, technique, cross, assist...
    UNIQUE (match_id, idx)
);
CREATE INDEX ON events (match_id, type);
CREATE INDEX ON events (player_id);

-- Positions of all visible players at the moment of a shot
CREATE TABLE freeze_frames (
    event_id    UUID NOT NULL REFERENCES events(event_id) ON DELETE CASCADE,
    player_id   INT NOT NULL REFERENCES players(player_id),
    position_id SMALLINT,
    teammate    BOOLEAN NOT NULL,              -- teammate of the shooter?
    x REAL NOT NULL,
    y REAL NOT NULL,
    PRIMARY KEY (event_id, player_id)
);

-- Analyst notes written on the website (full CRUD)
CREATE TABLE notes (
    note_id    SERIAL PRIMARY KEY,
    match_id   INT REFERENCES matches(match_id) ON DELETE CASCADE,
    player_id  INT REFERENCES players(player_id) ON DELETE CASCADE,
    event_id   UUID REFERENCES events(event_id) ON DELETE CASCADE,
    author     VARCHAR(60)  NOT NULL DEFAULT 'Аналитик',
    title      VARCHAR(120) NOT NULL CHECK (length(trim(title)) > 0),
    body       TEXT NOT NULL DEFAULT '' CHECK (length(body) <= 4000),
    tag        VARCHAR(20)  NOT NULL DEFAULT 'idea' CHECK (tag IN ('idea', 'mistake', 'tactic', 'star')),
    created_at TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX ON notes (match_id);
CREATE INDEX ON notes (player_id);

-- Texts written by the local AI model (Ollama), cached
CREATE TABLE ai_reports (
    report_id    SERIAL PRIMARY KEY,
    subject_type VARCHAR(10) NOT NULL CHECK (subject_type IN ('match', 'player', 'episode', 'question')),
    subject_key  VARCHAR(80) NOT NULL,
    model        VARCHAR(60) NOT NULL,
    content      TEXT NOT NULL,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (subject_type, subject_key, model)
);

-- Per-player, per-match numbers computed from events
CREATE VIEW player_match_stats AS
SELECT e.match_id,
       e.player_id,
       e.team_id,
       COUNT(*) FILTER (WHERE e.type IN ('Pass','Carry','Shot','Dribble','Ball Receipt*','Ball Recovery',
                                         'Interception','Clearance','Block','Miscontrol','Dispossessed')) AS touches,
       COUNT(*) FILTER (WHERE e.type = 'Pass')                                       AS passes,
       COUNT(*) FILTER (WHERE e.type = 'Pass' AND e.outcome IS NULL)                 AS passes_completed,
       COUNT(*) FILTER (WHERE e.type = 'Pass' AND (e.details->>'shot_assist' = 'true'
                                                OR e.details->>'goal_assist' = 'true')) AS key_passes,
       COUNT(*) FILTER (WHERE e.type = 'Pass' AND e.details->>'goal_assist' = 'true') AS assists,
       COUNT(*) FILTER (WHERE e.type = 'Pass' AND e.outcome IS NULL AND e.end_x >= 102
                          AND e.end_y BETWEEN 18 AND 62 AND e.x < 102)               AS passes_into_box,
       COUNT(*) FILTER (WHERE e.type = 'Shot')                                       AS shots,
       COUNT(*) FILTER (WHERE e.type = 'Shot' AND e.outcome IN ('Goal','Saved','Saved To Post')) AS shots_on_target,
       COUNT(*) FILTER (WHERE e.type = 'Shot' AND e.outcome = 'Goal')                AS goals,
       COALESCE(SUM(e.xg) FILTER (WHERE e.type = 'Shot'), 0)::NUMERIC(6,2)           AS xg,
       COUNT(*) FILTER (WHERE e.type = 'Dribble' AND e.outcome = 'Complete')         AS dribbles,
       COUNT(*) FILTER (WHERE e.type = 'Duel' AND e.subtype = 'Tackle'
                          AND e.outcome IN ('Won','Success In Play','Success Out'))  AS tackles,
       COUNT(*) FILTER (WHERE e.type = 'Interception')                               AS interceptions,
       COUNT(*) FILTER (WHERE e.type = 'Pressure')                                   AS pressures,
       COUNT(*) FILTER (WHERE e.type = 'Ball Recovery')                              AS recoveries,
       COUNT(*) FILTER (WHERE e.type = 'Clearance')                                  AS clearances,
       COUNT(*) FILTER (WHERE e.type IN ('Dispossessed','Miscontrol','Error'))       AS ball_losses,
       COUNT(*) FILTER (WHERE e.type = 'Foul Committed')                             AS fouls,
       COUNT(*) FILTER (WHERE e.type = 'Goal Keeper' AND e.subtype IN ('Shot Saved','Penalty Saved','Shot Saved Off Target','Shot Saved To Post','Smother')) AS saves
FROM events e
WHERE e.player_id IS NOT NULL
  AND e.period < 5            -- period 5 = penalty shoot-out, not part of match stats
GROUP BY e.match_id, e.player_id, e.team_id;
