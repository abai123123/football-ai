"""Generate AI texts before the demo, so they open instantly (saved in ai_reports).

Usage:
    python scripts/pregenerate_ai.py                 # the final: match, its episodes, its top players
    python scripts/pregenerate_ai.py --stage knockout  # all play-off matches (slower)
    python scripts/pregenerate_ai.py --players 20    # also the 20 best players of the tournament
"""
import argparse
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import ai  # noqa: E402
import analysis  # noqa: E402


def run(kind, key, prompt_fn):
    if ai.cached(kind, key):
        return "cached"
    t = time.time()
    text = "".join(ai.stream(kind, key, prompt_fn()))
    if text.startswith("⚠") or text.startswith("⚡"):
        return "FAILED (Ollama not answering)"
    return f"{time.time() - t:.0f}s"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--stage", choices=["final", "knockout", "all"], default="final")
    ap.add_argument("--players", type=int, default=0)
    args = ap.parse_args()
    comp = analysis.competitions()[0]
    ms = analysis.matches(comp["competition_id"], comp["season_id"])
    if args.stage == "final":
        ms = [m for m in ms if m["stage"] == "Final"]
    elif args.stage == "knockout":
        ms = [m for m in ms if m["stage"] != "Group Stage"]
    player_ids = []
    for m in ms:
        print(f"Match {m['home']} - {m['away']}:", run("match", m["match_id"], lambda: ai.match_prompt(m["match_id"])), flush=True)
        for e in analysis.episodes(m["match_id"]):
            if e["kind"] == "own_goal":
                continue
            print(f"  episode {e['minute']}' {e['player']}:", run("episode", e["id"], lambda: ai.episode_prompt(e["id"])), flush=True)
        d = analysis.match_full(m["match_id"])
        for side in ("home", "away"):
            player_ids += [p["player_id"] for p in sorted(d["lineups"][side], key=lambda p: -p["rating"])[:3]]
    if args.players:
        ps = sorted(analysis.players(comp["competition_id"], comp["season_id"]), key=lambda p: -(p["goals"] + p["xg"] + p["key_passes"] / 3))
        player_ids += [p["player_id"] for p in ps[:args.players]]
    for pid in dict.fromkeys(player_ids):
        print(f"Player {pid}:", run("player", pid, lambda: ai.player_prompt(pid)), flush=True)
    print("Done.")


if __name__ == "__main__":
    main()
