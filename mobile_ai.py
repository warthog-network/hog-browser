#!/usr/bin/env python3
"""AI chat for the Hog phone app.

server.mjs runs this as `python3 mobile_ai.py status` or
`python3 mobile_ai.py ask` with one JSON object on stdin. The phone can see
whether Ollama is running, the chat model names, and one reply. It cannot
name another computer. The reply is the model on this computer.
"""

import json
import os
import sys
from pathlib import Path

from guard import Guard


def phone_view(payload):
    payload = payload if isinstance(payload, dict) else {}
    models = []
    for name in payload.get("models") or []:
        text = str(name or "")[:80]
        if text and "embed" not in text and text not in models:
            models.append(text)
    return {
        "ok": bool(payload.get("ok")),
        "running": bool(payload.get("running")),
        "models": models[:40],
        "error": str(payload.get("error") or "")[:300],
        "model": str(payload.get("model") or "")[:80],
        "text": str(payload.get("text") or "")[:6000],
    }


def run(guard, action, raw=""):
    if action == "status":
        return phone_view(guard.phone_ai_status())
    if action == "ask":
        return phone_view(guard.phone_ai_ask(raw))
    return phone_view({"ok": False, "error": "That AI action is not available."})


def main(argv, stdin=None):
    action = argv[1] if len(argv) > 1 else "status"
    data = Path(os.environ.get("HOG_DATA") or (Path.home() / ".local" / "share" / "hog-browser"))
    raw = ""
    if action == "ask":
        source = stdin if stdin is not None else sys.stdin
        raw = source.read(9000)
        if len(raw) > 8000:
            payload = phone_view({"ok": False, "error": "That question is too long."})
            sys.stdout.write(json.dumps(payload))
            sys.stdout.write("\n")
            return 0
    try:
        payload = run(Guard(data), action, raw)
    except Exception as exc:  # noqa: BLE001 - report, never crash the API
        payload = phone_view({"ok": False, "error": str(exc)[:200] or "AI chat is not available."})
    sys.stdout.write(json.dumps(payload))
    sys.stdout.write("\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
