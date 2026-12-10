"""Convert a run saved by the original Cohab relay (dashboard-runs/<id>) into a public replay file.

Usage: python scripts/make-replay.py <run-dir> <out.json> --title "..." --question "..." [--context-file path]
Review the output before publishing: it contains every prompt and reply verbatim.
"""

import argparse
import json
from pathlib import Path

LENSES = {
    "codex": "Rules, judging criteria and weights, required tech, deadlines; comparable past winners.",
    "claude": "Underserved users and recurring problems in issue trackers, forums and docs; competing products.",
    "grok": "The sponsor's platform, priorities and official examples; published judge talks and writing.",
}
PANEL = [
    {"id": "codex", "name": "Codex", "provider": "cli-codex", "model": "Codex CLI", "lens": LENSES["codex"], "color": "#5cc8b6"},
    {"id": "claude", "name": "Claude", "provider": "cli-claude", "model": "Claude Code CLI", "lens": LENSES["claude"], "color": "#ee9775"},
    {"id": "grok", "name": "Grok", "provider": "cli-grok", "model": "Grok CLI", "lens": LENSES["grok"], "color": "#a79bf2"},
]


def stage_of(event):
    stage = event["stage"]
    if stage == "intake":
        return "brief"
    if stage == "agreement":
        if event["kind"] in ("request", "response") and "ballot" in event["title"].lower():
            return "ballot"
        return "decision"
    return stage


def repair(value):
    # The original relay decoded some CLI output with a replacement character where an apostrophe was.
    if isinstance(value, str):
        return value.replace("\ufffd", "\u2019")
    if isinstance(value, list):
        return [repair(item) for item in value]
    if isinstance(value, dict):
        return {key: repair(item) for key, item in value.items()}
    return value


def convert(event):
    event = repair(event)
    out = {key: value for key, value in event.items() if key != "provider"}
    out["actor"] = event["provider"]
    out["stage"] = stage_of(event)
    if out.get("status") == "interrupted":
        out["status"] = "stopped"
    data = out.get("data")
    if isinstance(data, dict) and isinstance(data.get("pitches"), dict):
        data["pitches"] = {
            key: {"title": pitch["title"], "pitch": pitch["pitch"], "author": pitch.get("provider", "")}
            for key, pitch in data["pitches"].items()
        }
    return out


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("run")
    parser.add_argument("out")
    parser.add_argument("--title", required=True)
    parser.add_argument("--question", required=True)
    parser.add_argument("--context-file")
    parser.add_argument("--note", default="")
    args = parser.parse_args()
    run = Path(args.run)
    spec = json.loads((run / "input.json").read_text(encoding="utf-8"))
    events = [convert(json.loads(line)) for line in (run / "events.jsonl").read_text(encoding="utf-8").splitlines() if line]
    status = next((event["status"] for event in reversed(events) if event.get("status")), "stopped")
    context = Path(args.context_file).read_text(encoding="utf-8") if args.context_file else spec.get("url", "")
    snapshot = {
        "id": f"replay-{spec['id'][:8]}",
        "mode": "replay",
        "created": spec["created"],
        "source": args.note,
        "brief": {"title": args.title, "question": args.question, "context": context, "constraints": spec.get("constraints", "")},
        "panel": {"panelists": PANEL, "chair": "claude", "ideasEach": 1, "debateRounds": 1, "revote": False, "rule": "unanimous", "review": True},
        "status": status,
        "events": events,
    }
    Path(args.out).parent.mkdir(parents=True, exist_ok=True)
    Path(args.out).write_text(json.dumps(snapshot, ensure_ascii=False), encoding="utf-8")
    print(f"{len(events)} events, status {status} -> {args.out}")


if __name__ == "__main__":
    main()
