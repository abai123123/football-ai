-- Sample data
-- Run:  psql -d football_db -f db/seed.sql

TRUNCATE venues, sponsors, leagues, league_sponsors, teams, players,
         statistics, matches, match_teams RESTART IDENTITY CASCADE;

INSERT INTO venues (name, address, capacity) VALUES
('Астана Арена', 'пр. Туран 48, Астана', 30000),
('Центральный стадион', 'ул. Абая 48, Алматы', 23804),
('Астана Спорт Комплекс', 'ул. Кабанбай батыра 21, Астана', 10000);

INSERT INTO sponsors (name, industry, amount) VALUES
('Red Bull', 'Энергетические напитки', 500000.00),
('Nike', 'Спортивная одежда', 750000.00),
('Kaspi.kz', 'Финансы и технологии', 1000000.00),
('Adidas', 'Спортивная одежда', 600000.00);

INSERT INTO leagues (name, season, country) VALUES
('Премьер-лига', '2025/2026', 'Казахстан'),
('Кубок страны', '2025', 'Казахстан');

INSERT INTO league_sponsors (league_id, sponsor_id) VALUES
(1, 1), (1, 3), (1, 2),
(2, 2), (2, 4);

INSERT INTO teams (league_id, name, city, coach) VALUES
(1, 'ФК Кайрат', 'Алматы', 'Рафаэль Уразбахтин'),
(1, 'ФК Астана', 'Астана', 'Григорий Бабаян'),
(1, 'ФК Ордабасы', 'Шымкент', 'Кирилл Кекер'),
(2, 'ФК Тобол', 'Костанай', 'Нурбол Жумаскалиев');

INSERT INTO players (team_id, full_name, date_of_birth, position, jersey_number) VALUES
(1, 'Жоао Пауло', '1988-06-02', 'Нападающий', 11),
(1, 'Дастан Сатпаев', '2002-04-15', 'Полузащитник', 8),
(2, 'Марин Томасов', '1987-08-31', 'Нападающий', 10),
(2, 'Макс Эбонг', '1999-08-26', 'Полузащитник', 7),
(3, 'Бауыржан Исламхан', '1993-02-23', 'Полузащитник', 9),
(4, 'Ислам Чесноков', '1999-11-21', 'Нападающий', 17);

INSERT INTO statistics (player_id, points, wins, losses, draws, rank) VALUES
(1, 15, 10, 2, 3, 1),
(2, 8, 9, 3, 3, 5),
(3, 12, 8, 4, 3, 2),
(4, 5, 8, 4, 3, 8),
(5, 7, 6, 5, 2, 6),
(6, 10, 7, 3, 4, 3);

INSERT INTO matches (league_id, venue_id, date_time, score, match_type, status) VALUES
(1, 2, '2026-05-10 18:00:00', '2-1', 'Регулярный матч', 'Завершен'),
(1, 1, '2026-05-17 19:30:00', '0-0', 'Регулярный матч', 'Завершен'),
(2, 3, '2026-06-01 17:00:00', '3-2', 'Финал Кубка', 'Завершен');

INSERT INTO match_teams (match_id, team_id) VALUES
(1, 1), (1, 2),
(2, 2), (2, 3),
(3, 1), (3, 4);
