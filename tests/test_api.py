"""API: read endpoints, notes CRUD, validation and error handling."""
import psycopg2

import ai
import db
from conftest import FINAL, MESSI, MBAPPE


def test_health(client):
    r = client.get("/api/health")
    assert r.status_code == 200 and r.get_json()["database"] is True


def test_matches_list(client):
    data = client.get("/api/matches").get_json()
    assert len(data) == 64
    assert {"home", "away", "home_xg", "away_xg"} <= set(data[0])


def test_match_detail(client):
    d = client.get(f"/api/matches/{FINAL}").get_json()
    assert d["match"]["home"] == "Argentina" and d["match"]["away"] == "France"
    assert d["formations"]["home"][0]["formation"] == "4-3-3"
    assert len(d["lineups"]["home"]) >= 11
    p = d["probabilities"]["post"]
    assert abs(p["home"] + p["draw"] + p["away"] - 100) <= 1


def test_tactics_replay_episodes(client):
    t = client.get(f"/api/matches/{FINAL}/tactics").get_json()
    assert len(t["average"]) >= 22 and "zones" in t and "scenarios" in t
    r = client.get(f"/api/matches/{FINAL}/replay").get_json()
    assert len(r["events"]) > 2000 and len(r["periods"]) == 4
    eps = client.get(f"/api/matches/{FINAL}/episodes").get_json()
    goals = [e for e in eps if e["kind"] == "goal"]
    assert len(goals) == 6  # 3:3 after extra time, all goals are shots


def test_episode_detail_starts_with_ball_loss(client):
    eps = client.get(f"/api/matches/{FINAL}/episodes").get_json()
    e80 = next(e for e in eps if e["minute"] == 80 and e["kind"] == "goal")
    d = client.get(f"/api/episodes/{e80['id']}").get_json()
    assert d["chain"][0]["player"] == "Lionel Messi" and d["chain"][0]["type"] == "Dispossessed"
    assert d["shot"]["outcome"] == "Goal"
    assert all(a["status"] in ("good", "warn", "bad") for a in d["advice"])


def test_players_and_profile(client):
    top = client.get("/api/players?sort=goals&limit=2").get_json()
    assert top[0]["player_id"] == MBAPPE and top[0]["goals"] == 8
    p = client.get(f"/api/players/{MESSI}").get_json()
    assert p["player"]["goals"] == 7 and len(p["radar"]) == 10 and len(p["games"]) == 7


def test_insights_and_search(client):
    i = client.get("/api/insights").get_json()
    assert len(i["teams"]) == 32 and i["clinical"][0]["player_id"] == MBAPPE
    s = client.get("/api/search-index").get_json()
    assert len(s["matches"]) == 64 and len(s["goals"]) > 150


def test_quick_answer(client):
    r = client.get(f"/api/matches/{FINAL}/quick/deserved").get_json()
    assert "3:3" in r["answer"]


def test_not_found_and_bad_ids(client):
    assert client.get("/api/matches/1").status_code == 404
    assert client.get("/api/episodes/not-a-uuid").status_code == 404
    assert client.get("/api/matches/1/quick/best").status_code == 404


def test_notes_crud(client):
    # Create
    r = client.post("/api/notes", json={"title": "pytest note", "body": "first", "tag": "tactic", "match_id": FINAL})
    assert r.status_code == 201
    nid = r.get_json()["note_id"]
    try:
        # Read
        rows = client.get(f"/api/notes?match_id={FINAL}").get_json()
        assert any(n["note_id"] == nid and n["home"] == "Argentina" for n in rows)
        # Update
        r = client.put(f"/api/notes/{nid}", json={"body": "edited"})
        assert r.status_code == 200 and r.get_json()["body"] == "edited"
    finally:
        # Delete
        assert client.delete(f"/api/notes/{nid}").status_code == 200
    assert client.delete(f"/api/notes/{nid}").status_code == 404


def test_notes_validation(client):
    assert client.post("/api/notes", json={"title": "", "match_id": FINAL}).status_code == 400
    assert client.post("/api/notes", json={"title": "x"}).status_code == 400            # not linked to anything
    assert client.post("/api/notes", json={"title": "x", "match_id": 1}).status_code == 400   # unknown match
    assert client.post("/api/notes", json={"title": "x", "match_id": FINAL, "tag": "bad"}).status_code == 400
    assert client.post("/api/notes", data="not json").status_code == 400
    assert client.post("/api/notes", json={"title": "x" * 121, "match_id": FINAL}).status_code == 400


def test_sql_injection_is_harmless(client):
    r = client.post("/api/notes", json={"title": "'); DROP TABLE notes; --", "match_id": FINAL})
    assert r.status_code == 201
    client.delete(f"/api/notes/{r.get_json()['note_id']}")
    assert client.get("/api/notes").status_code == 200  # table still exists


def test_database_down_returns_503(client, monkeypatch):
    monkeypatch.setitem(db.DB, "port", 1)  # nothing listens there
    db.reset_pool()
    try:
        r = client.get(f"/api/matches/{FINAL}/episodes")
        assert r.status_code == 503
        assert "недоступна" in r.get_json()["error"]
    finally:
        monkeypatch.undo()
        db.reset_pool()
    assert client.get("/api/health").get_json()["database"] is True


def test_ai_fallback_when_ollama_is_off(client, monkeypatch):
    monkeypatch.setattr(ai, "OLLAMA", "http://localhost:1")
    r = client.post(f"/api/ai/player/{MESSI}?refresh=1")
    text = r.get_data(as_text=True)
    assert r.status_code == 200
    assert "автоматический разбор" in text and "Сильные стороны" in text


def test_ask_validation(client):
    assert client.post(f"/api/ai/ask/{FINAL}", json={"question": "x"}).status_code == 400
    assert client.post("/api/ai/ask/1", json={"question": "кто лучший?"}).status_code == 404
