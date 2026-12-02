-- PitchLab — queries for the defense (Abay, Zakir)
-- In pgAdmin: select ONE query with the mouse and press F5 (Execute) — only the selection runs.

-- 1. LIVE DEMO: notes written on the website (run after each Create / Update / Delete)
SELECT note_id, title, tag, author, created_at, updated_at
FROM notes
ORDER BY note_id DESC;

-- 2. How many rows are in each table
SELECT 'matches' AS table_name, COUNT(*) FROM matches
UNION ALL SELECT 'teams', COUNT(*) FROM teams
UNION ALL SELECT 'players', COUNT(*) FROM players
UNION ALL SELECT 'lineups', COUNT(*) FROM lineups
UNION ALL SELECT 'events', COUNT(*) FROM events
UNION ALL SELECT 'freeze_frames', COUNT(*) FROM freeze_frames
UNION ALL SELECT 'notes', COUNT(*) FROM notes
UNION ALL SELECT 'ai_reports', COUNT(*) FROM ai_reports;

-- 3. The final with both team names (JOIN teams twice: home and away)
SELECT m.match_id, m.match_date, m.stage, h.name AS home, m.home_score, m.away_score, a.name AS away
FROM matches m
JOIN teams h ON h.team_id = m.home_team_id
JOIN teams a ON a.team_id = m.away_team_id
WHERE m.stage = 'Final';

-- 4. Top scorers from the view (penalty shoot-out excluded)
SELECT p.name, SUM(s.goals) AS goals, ROUND(SUM(s.xg), 2) AS xg
FROM player_match_stats s
JOIN players p USING (player_id)
GROUP BY p.name
ORDER BY goals DESC, xg DESC
LIMIT 5;

-- 5. Average positions of players in the final (used by the 3D tactics)
SELECT p.name, ROUND(AVG(e.x)::numeric, 1) AS avg_x, ROUND(AVG(e.y)::numeric, 1) AS avg_y, COUNT(*) AS actions
FROM events e
JOIN players p USING (player_id)
WHERE e.match_id = 3869685 AND e.x IS NOT NULL
GROUP BY p.name
ORDER BY actions DESC
LIMIT 11;

-- 6. Many-to-many: who played in the final (lineups links matches and players)
SELECT t.name AS team, l.jersey_number, p.name, l.position, l.minutes_played
FROM lineups l
JOIN players p USING (player_id)
JOIN teams t ON t.team_id = l.team_id
WHERE l.match_id = 3869685 AND l.is_starter
ORDER BY t.name, l.position_id;

-- 7. Constraints work: these are REJECTED by the database (run one to show the error)
-- foreign key: match 1 does not exist
INSERT INTO notes (match_id, title) VALUES (1, 'test');
-- CHECK: tag must be one of idea / mistake / tactic / star
INSERT INTO notes (match_id, title, tag) VALUES (3869685, 'test', 'spam');
-- CHECK: score cannot be negative
UPDATE matches SET home_score = -1 WHERE match_id = 3869685;

-- 8. Keys and constraints of a table
SELECT conname AS constraint_name, contype AS type, pg_get_constraintdef(oid) AS definition
FROM pg_constraint
WHERE conrelid = 'notes'::regclass;
