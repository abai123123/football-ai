-- Football league database schema (PostgreSQL)
-- Run:  psql -d football_db -f db/schema.sql

DROP TABLE IF EXISTS match_teams, matches, statistics, players, teams,
                     league_sponsors, leagues, sponsors, venues CASCADE;

CREATE TABLE venues (
    venue_id  SERIAL PRIMARY KEY,
    name      VARCHAR(100) NOT NULL,
    address   VARCHAR(200),
    capacity  INT CHECK (capacity > 0)
);

CREATE TABLE sponsors (
    sponsor_id SERIAL PRIMARY KEY,
    name       VARCHAR(100) NOT NULL,
    industry   VARCHAR(100),
    amount     NUMERIC(12,2) CHECK (amount >= 0)
);

CREATE TABLE leagues (
    league_id SERIAL PRIMARY KEY,
    name      VARCHAR(100) NOT NULL,
    season    VARCHAR(20),
    country   VARCHAR(50)
);

-- many-to-many: leagues <-> sponsors
CREATE TABLE league_sponsors (
    league_id  INT REFERENCES leagues(league_id)   ON DELETE CASCADE,
    sponsor_id INT REFERENCES sponsors(sponsor_id) ON DELETE CASCADE,
    PRIMARY KEY (league_id, sponsor_id)
);

CREATE TABLE teams (
    team_id   SERIAL PRIMARY KEY,
    league_id INT REFERENCES leagues(league_id) ON DELETE SET NULL,
    name      VARCHAR(100) NOT NULL UNIQUE,
    city      VARCHAR(100),
    coach     VARCHAR(100)
);

CREATE TABLE players (
    player_id     SERIAL PRIMARY KEY,
    team_id       INT REFERENCES teams(team_id) ON DELETE SET NULL,
    full_name     VARCHAR(100) NOT NULL,
    date_of_birth DATE,
    position      VARCHAR(50),
    jersey_number INT CHECK (jersey_number BETWEEN 1 AND 99)
);

-- one-to-one with players (player_id is UNIQUE)
CREATE TABLE statistics (
    stat_id   SERIAL PRIMARY KEY,
    player_id INT NOT NULL UNIQUE REFERENCES players(player_id) ON DELETE CASCADE,
    points    INT DEFAULT 0 CHECK (points >= 0),
    wins      INT DEFAULT 0 CHECK (wins >= 0),
    losses    INT DEFAULT 0 CHECK (losses >= 0),
    draws     INT DEFAULT 0 CHECK (draws >= 0),
    rank      INT CHECK (rank > 0)
);

CREATE TABLE matches (
    match_id   SERIAL PRIMARY KEY,
    league_id  INT REFERENCES leagues(league_id) ON DELETE SET NULL,
    venue_id   INT REFERENCES venues(venue_id)   ON DELETE SET NULL,
    date_time  TIMESTAMP,
    score      VARCHAR(10),
    match_type VARCHAR(50),
    status     VARCHAR(30)
);

-- many-to-many: matches <-> teams
CREATE TABLE match_teams (
    match_id INT REFERENCES matches(match_id) ON DELETE CASCADE,
    team_id  INT REFERENCES teams(team_id)    ON DELETE CASCADE,
    PRIMARY KEY (match_id, team_id)
);
