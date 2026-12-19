"""Stand-in for cursor-agent ACP (tests only).

session/new reports modes (current one is agent) and models.availableModels
with bracketed ids, as cursor-agent 2026.12.15 does.
"""

import json
import os
import sys
import time

MODE = os.environ.get("CURSOR_STUB_MODE", "lines")
START_MS = float(os.environ.get("CURSOR_STUB_START_MS") or 0)
LOG = os.environ.get("CURSOR_STUB_LOG")
TURNS = json.loads(os.environ.get("CURSOR_STUB_LINES") or "null") or [["press cmd+t\n", 'done "ok"\n']]
PROMPT_IMAGES = os.environ.get("CURSOR_STUB_IMAGES", "1") == "1"
SESSIONS = 0
PROMPTS = 0
MODELS = [
    {"modelId": "composer-2.5[fast=false]", "name": "Composer 2.5"},
    {"modelId": "composer-2.5[fast=true]", "name": "Composer 2.5 Fast"},
    {"modelId": "grok-4.7[context=256k,reasoning_effort=high,fast=true]", "name": "Grok 4.7"},
    {"modelId": "grok-4.7[context=256k,reasoning_effort=low,fast=true]", "name": "Grok 4.7 Low"},
    {"modelId": "default[]", "name": "Auto"},
]
KNOWN_MODELS = {row["modelId"] for row in MODELS}


def log(entry):
    if LOG:
        with open(LOG, "a", encoding="utf-8") as fh:
            fh.write(json.dumps(entry) + "\n")


def out(msg):
    sys.stdout.write(json.dumps(msg) + "\n")
    sys.stdout.flush()


def read():
    line = sys.stdin.readline()
    if not line:
        sys.exit(0)
    msg = json.loads(line)
    log({"in": msg})
    return msg


def cli():
    args = sys.argv[1:]
    log({"argv": args, "cwd": os.getcwd(), "env": sorted(os.environ), "path": os.environ.get("PATH", "")})
    if args != ["--disable-auto-update", "--trust", "acp"]:
        print(f"stub: unsupported {args}", file=sys.stderr)
        return 2
    if os.environ.get("CURSOR_STUB_DIE") == "1":
        sys.stderr.write(os.environ.get("CURSOR_STUB_STDERR", "died") + "\n")
        sys.stderr.flush()
        return 1
    if START_MS:
        time.sleep(START_MS / 1000)
    return serve()


def serve():
    global SESSIONS, PROMPTS
    init_caps = {
        "promptCapabilities": {"image": PROMPT_IMAGES, "text": True},
    }
    while True:
        msg = read()
        method, rid, params = msg.get("method"), msg.get("id"), msg.get("params") or {}
        if rid is None:
            continue
        if method == "initialize":
            out(
                {
                    "jsonrpc": "2.0",
                    "id": rid,
                    "result": {"protocolVersion": 1, "agentCapabilities": init_caps, "authMethods": [{"id": "cursor_login"}]},
                }
            )
        elif method == "authenticate":
            if MODE == "signed-out":
                out({"jsonrpc": "2.0", "id": rid, "error": {"code": -32000, "message": "Authentication required"}})
            else:
                out({"jsonrpc": "2.0", "id": rid, "result": {}})
        elif method == "session/new":
            delay = float(os.environ.get("CURSOR_STUB_SESSION_MS") or 0)
            if delay:
                time.sleep(delay / 1000)
            SESSIONS += 1
            sid = f"sess_{SESSIONS}"
            mode_rows = [
                {"id": "agent", "name": "Agent"},
                {"id": "plan", "name": "Plan"},
                {"id": "ask", "name": "Ask"},
            ]
            if MODE == "no-ask":
                mode_rows = [row for row in mode_rows if row["id"] != "ask"]
            models = MODELS
            if os.environ.get("CURSOR_STUB_MODELS_ONCE") == "1" and SESSIONS > 1:
                models = [{"modelId": "default[]", "name": "Auto"}]
            out(
                {
                    "jsonrpc": "2.0",
                    "id": rid,
                    "result": {
                        "sessionId": sid,
                        "modes": {"currentModeId": "agent", "availableModes": mode_rows},
                        "models": {
                            "currentModelId": os.environ.get("CURSOR_STUB_CURRENT") or "default[]",
                            "availableModels": models,
                        },
                    },
                }
            )
        elif method == "session/set_mode":
            rejected = MODE == "mode-fail" or (MODE == "no-ask" and params.get("modeId") == "ask")
            if rejected:
                out({"jsonrpc": "2.0", "id": rid, "error": {"code": -32000, "message": "mode rejected"}})
            else:
                out({"jsonrpc": "2.0", "id": rid, "result": {}})
        elif method == "session/set_model":
            if str(params.get("modelId") or "") not in KNOWN_MODELS:
                out({"jsonrpc": "2.0", "id": rid, "error": {"code": -32602, "message": "unknown model"}})
            else:
                out({"jsonrpc": "2.0", "id": rid, "result": {}})
        elif method == "session/prompt":
            PROMPTS += 1
            sid = params.get("sessionId")
            if MODE == "permission":
                out(
                    {
                        "jsonrpc": "2.0",
                        "id": 9001,
                        "method": "session/request_permission",
                        "params": {
                            "sessionId": sid,
                            "options": [
                                {"optionId": "allow", "name": "Allow", "kind": "allow_once"},
                                {"optionId": "reject", "name": "Reject", "kind": "reject_once"},
                            ],
                        },
                    }
                )
                while True:
                    reply = read()
                    if reply.get("id") == 9001:
                        break
                time.sleep(30)
                continue
            if MODE == "tool":
                out(
                    {
                        "jsonrpc": "2.0",
                        "method": "session/update",
                        "params": {
                            "sessionId": sid,
                            "update": {"sessionUpdate": "tool_call", "toolCallId": "t1", "title": "run"},
                        },
                    }
                )
                out({"jsonrpc": "2.0", "id": rid, "result": {"stopReason": "error"}})
                continue
            if MODE == "hang":
                continue
            if MODE == "stale":
                out(
                    {
                        "jsonrpc": "2.0",
                        "method": "session/update",
                        "params": {
                            "sessionId": "stale-session",
                            "update": {
                                "sessionUpdate": "agent_message_chunk",
                                "content": {"type": "text", "text": "GHOST"},
                            },
                        },
                    }
                )
            if MODE == "flood":
                for _ in range(400):
                    out(
                        {
                            "jsonrpc": "2.0",
                            "method": "session/update",
                            "params": {
                                "sessionId": sid,
                                "update": {
                                    "sessionUpdate": "agent_message_chunk",
                                    "content": {"type": "text", "text": "x"},
                                },
                            },
                        }
                    )
            chunks = TURNS[min(PROMPTS - 1, len(TURNS) - 1)]
            text = "".join(chunks)
            for i in range(0, len(text), 5):
                out(
                    {
                        "jsonrpc": "2.0",
                        "method": "session/update",
                        "params": {
                            "sessionId": sid,
                            "update": {
                                "sessionUpdate": "agent_message_chunk",
                                "content": {"type": "text", "text": text[i : i + 5]},
                            },
                        },
                    }
                )
            out({"jsonrpc": "2.0", "method": "session/update", "params": {"sessionId": sid, "update": {"sessionUpdate": "agent_thought_chunk", "content": {"type": "text", "text": "think"}}}})
            out({"jsonrpc": "2.0", "id": rid, "result": {"stopReason": "end_turn"}})
            if MODE == "sticky":
                time.sleep(30)
        elif method == "session/cancel":
            out({"jsonrpc": "2.0", "id": rid, "result": {}})
        else:
            out({"jsonrpc": "2.0", "id": rid, "error": {"code": -32601, "message": f"stub: {method}"}})


if __name__ == "__main__":
    sys.exit(cli())