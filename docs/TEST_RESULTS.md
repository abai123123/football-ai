# Test results

PitchLab · Authors: **Abay, Zakir** · Repository: https://github.com/abai123123/football-ai

Run: `.venv/bin/python -m pytest tests -v` — 2026-12-01 18:38, macOS, Python 3.9.6, PostgreSQL 19, pytest 8.3.4

```
test_analysis.py::test_distribution_from_shots_sums_to_one PASSED  [  3%]
test_analysis.py::test_outcome_probabilities PASSED                [  6%]
test_analysis.py::test_location_xg_prefers_close_central_shots PASSED [ 10%]
test_analysis.py::test_geometry_helpers PASSED                     [ 13%]
test_analysis.py::test_rating_bounds PASSED                        [ 16%]
test_analysis.py::test_attack_channel PASSED                       [ 20%]
test_api.py::test_health PASSED                                    [ 23%]
test_api.py::test_matches_list PASSED                              [ 26%]
test_api.py::test_match_detail PASSED                              [ 30%]
test_api.py::test_tactics_replay_episodes PASSED                   [ 33%]
test_api.py::test_episode_detail_starts_with_ball_loss PASSED      [ 36%]
test_api.py::test_players_and_profile PASSED                       [ 40%]
test_api.py::test_insights_and_search PASSED                       [ 43%]
test_api.py::test_quick_answer PASSED                              [ 46%]
test_api.py::test_not_found_and_bad_ids PASSED                     [ 50%]
test_api.py::test_notes_crud PASSED                                [ 53%]
test_api.py::test_notes_validation PASSED                          [ 56%]
test_api.py::test_sql_injection_is_harmless PASSED                 [ 60%]
test_api.py::test_database_down_returns_503 PASSED                 [ 63%]
test_api.py::test_ai_fallback_when_ollama_is_off PASSED            [ 66%]
test_api.py::test_ask_validation PASSED                            [ 70%]
test_database.py::test_tables_have_data PASSED                     [ 73%]
test_database.py::test_final_score_matches_reality PASSED          [ 76%]
test_database.py::test_view_excludes_penalty_shootout PASSED       [ 80%]
test_database.py::test_foreign_key_blocks_unknown_match PASSED     [ 83%]
test_database.py::test_check_constraint_blocks_bad_tag PASSED      [ 86%]
test_database.py::test_check_constraint_blocks_empty_title PASSED  [ 90%]
test_database.py::test_check_constraint_blocks_negative_score PASSED [ 93%]
test_database.py::test_unique_ai_report_per_subject PASSED         [ 96%]
test_database.py::test_cascade_delete_removes_dependent_rows PASSED [100%]
============================== 30 passed in 1.54s ==============================
```
