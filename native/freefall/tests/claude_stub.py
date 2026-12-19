"""Stand-in for the Claude CLI (tests only)."""

import json
import os
import sys
import time
from pathlib import Path

MODE = os.environ.get("CLAUDE_STUB_MODE", "lines")
START_MS = float(os.environ.get("CLAUDE_STUB_START_MS") or 0)
LOG = os.environ.get("CLAUDE_STUB_LOG")
TURNS = json.loads(os.environ.get("CLAUDE_STUB_LINES") or "null") or [["press cmd+t\n", 'done "ok"\n']]
COUNTER = os.environ.get("CLAUDE_STUB_COUNTER", "")
SEEN_INPUTS: list[dict] = []


def turn_no() -> int:
    n = 0
    if COUNTER:
        try:
            n = int(Path(COUNTER).read_text(encoding="utf-8"))
        except OSError:
            n = 0
        n += 1
        Path(COUNTER).write_text(str(n), encoding="utf-8")
        return n
    return 1


def log(entry):
    if LOG:
        if isinstance(entry, dict):
            entry = {**entry, "pid": os.getpid()}
        with open(LOG, "a", encoding="utf-8") as fh:
            fh.write(json.dumps(entry) + "\n")


def out(msg):
    sys.stdout.write(json.dumps(msg) + "\n")
    sys.stdout.flush()


def stream_text(text: str):
    for i in range(0, len(text), 4):
        chunk = text[i : i + 4]
        out(
            {
                "type": "stream_event",
                "event": {
                    "type": "content_block_delta",
                    "index": 0,
                    "delta": {"type": "text_delta", "text": chunk},
                },
            }
        )


def cli():
    args = sys.argv[1:]
    log({"argv": args, "cwd": os.getcwd(), "env": sorted(os.environ), "path": os.environ.get("PATH", "")})
    if args[:2] == ["auth", "status"]:
        if MODE == "signed-out":
            print('{"loggedIn": false}')
            return 0
        print('{"loggedIn": true}')
        return 0
    if "-p" in args and "stream-json" in args:
        if START_MS:
            time.sleep(START_MS / 1000)
        if MODE == "signed-out":
            out({"type": "result", "is_error": True, "result": "Not logged in"})
            return 0
        if MODE == "plan-limit":
            out({"type": "result", "is_error": True, "result": "rate limit reached"})
            return 0
        return serve()
    print(f"stub: unsupported {args}", file=sys.stderr)
    return 2


def serve():
    while True:
        line = sys.stdin.readline()
        if not line:
            return 0
        msg = json.loads(line)
        log({"in": msg})
        SEEN_INPUTS.append(msg)
        turn = turn_no()
        if MODE == "hang":
            continue
        if MODE == "tool":
            out(
                {
                    "type": "stream_event",
                    "event": {"type": "content_block_start", "index": 0, "content_block": {"type": "tool_use"}},
                }
            )
            out({"type": "result", "is_error": False, "result": ""})
            return 0
        if MODE == "error-event":
            out({"type": "error", "error": {"message": "boom"}})
            return 0
        if MODE == "thinking":
            out(
                {
                    "type": "stream_event",
                    "event": {
                        "type": "content_block_start",
                        "index": 0,
                        "content_block": {"type": "thinking"},
                    },
                }
            )
            out(
                {
                    "type": "stream_event",
                    "event": {
                        "type": "content_block_delta",
                        "index": 0,
                        "delta": {"type": "thinking_delta", "thinking": "hmm"},
                    },
                }
            )
            out(
                {
                    "type": "stream_event",
                    "event": {
                        "type": "content_block_delta",
                        "index": 0,
                        "delta": {"type": "signature_delta", "signature": "sig"},
                    },
                }
            )
        text = "".join(TURNS[min(turn - 1 if turn else 0, len(TURNS) - 1)])
        stream_text(text)
        out({"type": "stream_event", "event": {"type": "message_stop"}})
        if MODE in ("sticky", "delay-result"):
            time.sleep(30)
        out({"type": "result", "is_error": False, "result": text})


if __name__ == "__main__":
    sys.exit(cli())