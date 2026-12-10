"""One prompt through a signed-in provider CLI. Reads a JSON request on stdin, writes NDJSON events to stdout.

Request: {"cli": "codex" | "claude" | "grok", "prompt": str, "search": bool, "model": str}
Events:  {"type": "activity", "label", "detail"}, then {"type": "reply", "text"} or {"type": "error", "message"}
"""

import json
import os
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory

sys.path.insert(0, str(Path(__file__).resolve().parent))
from relay import launch, resolve_cli  # noqa: E402

NAMES = {"codex": "Codex", "claude": "Claude", "grok": "Grok"}


def send(event):
    print(json.dumps(event, ensure_ascii=True), flush=True)


def probe():
    found = []
    for key, provider in NAMES.items():
        try:
            resolve_cli(provider)
            found.append(key)
        except RuntimeError:
            pass
    send({"type": "probe", "clis": found})


def main():
    if "--probe" in sys.argv:
        probe()
        return
    try:
        request = json.loads(sys.stdin.readline())
        provider = NAMES[request["cli"]]
        prompt = str(request["prompt"])
    except (ValueError, KeyError, TypeError):
        send({"type": "error", "message": "Invalid relay request."})
        return
    model = str(request.get("model") or "").strip()
    if model:
        os.environ[f"COHAB_{provider.upper()}_MODEL"] = model
    try:
        executable = resolve_cli(provider)
        with TemporaryDirectory(prefix=f"cohab-{request['cli']}-") as directory:
            reply = launch(
                provider, executable, prompt, Path(directory), bool(request.get("search")),
                on_activity=lambda label, detail: send({"type": "activity", "label": label, "detail": detail}),
                deep=True,
            )
        send({"type": "reply", "text": reply})
    except subprocess.TimeoutExpired:
        send({"type": "error", "message": f"{provider} exceeded its time budget."})
    except (OSError, RuntimeError) as error:
        send({"type": "error", "message": str(error)[:600]})


if __name__ == "__main__":
    main()
