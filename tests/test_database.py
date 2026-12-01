"""Database: data is imported, constraints and keys keep it consistent."""
import psycopg2
import pytest

from db import DB, query
from conftest import FINAL


def test_tables_have_data():
    counts = {t: query(f"SELECT COUNT(*) AS n FROM {t}")[0]["n"]
              for t in ("competitions", "teams", "players", "matches", "lineups", "events", "freeze_frames")}
    assert counts["matches"] == 64
    assert counts["teams"] == 32
    assert counts["events"] > 200_000
    assert all(n > 0 for n in counts.values())


def test_final_score_matches_reality():
    m = query("SELECT home_score, away_score, stage FROM matches WHERE match_id = %s", (FINAL,))[0]
    assert (m["home_score"], m["away_score"], m["stage"]) == (3, 3, "Final")


def test_view_excludes_penalty_shootout():
    # real World Cup 2022 numbers: Mbappé 8 goals, Messi 7 (shoot-outs are not counted)
    rows = query("""SELECT p.name, SUM(s.goals) AS g FROM player_match_stats s JOIN players p USING (player_id)
                    GROUP BY p.name ORDER BY g DESC LIMIT 2""")
    assert [int(r["g"]) for r in rows] == [8, 7]


def _expect_violation(sql, params, error):
    conn = psycopg2.connect(**DB)
    try:
        with pytest.raises(error):
            conn.cursor().execute(sql, params)
    finally:
        conn.rollback()
        conn.close()


def test_foreign_key_blocks_unknown_match():
    _expect_violation("INSERT INTO notes (match_id, title) VALUES (%s, 'x')", (1,), psycopg2.errors.ForeignKeyViolation)


def test_check_constraint_blocks_bad_tag():
    _expect_violation("INSERT INTO notes (match_id, title, tag) VALUES (%s, 'x', 'spam')", (FINAL,), psycopg2.errors.CheckViolation)


def test_check_constraint_blocks_empty_title():
    _expect_violation("INSERT INTO notes (match_id, title) VALUES (%s, '   ')", (FINAL,), psycopg2.errors.CheckViolation)


def test_check_constraint_blocks_negative_score():
    _expect_violation("UPDATE matches SET home_score = -1 WHERE match_id = %s", (FINAL,), psycopg2.errors.CheckViolation)


def test_unique_ai_report_per_subject():
    conn = psycopg2.connect(**DB)
    try:
        cur = conn.cursor()
        cur.execute("INSERT INTO ai_reports (subject_type, subject_key, model, content) VALUES ('match','test-x','m','a')")
        with pytest.raises(psycopg2.errors.UniqueViolation):
            cur.execute("INSERT INTO ai_reports (subject_type, subject_key, model, content) VALUES ('match','test-x','m','b')")
    finally:
        conn.rollback()
        conn.close()


def test_cascade_delete_removes_dependent_rows():
    # inside a transaction that is rolled back: deleting a match deletes its events (ON DELETE CASCADE)
    conn = psycopg2.connect(**DB)
    try:
        cur = conn.cursor()
        cur.execute("DELETE FROM matches WHERE match_id = %s", (FINAL,))
        cur.execute("SELECT COUNT(*) FROM events WHERE match_id = %s", (FINAL,))
        assert cur.fetchone()[0] == 0
    finally:
        conn.rollback()
        conn.close()
    assert query("SELECT COUNT(*) AS n FROM events WHERE match_id = %s", (FINAL,))[0]["n"] > 3000
