"""`claude-cli:` provider: the user's Claude CLI in stream-json mode (stub only)."""

import asyncio
import json
import os
import stat
import sys
from pathlib import Path
from types import SimpleNamespace

import pytest
from PIL import Image

from freefall.config import Config
from freefall.providers import claude_cli, get_provider
from freefall.providers.base import Message, ProviderError
from freefall.types import Frame

STUB = Path(__file__).with_name("claude_stub.py")
MSGS = [Message("system", "SYS"), Message("user", "turn one")]
MSGS2 = [Message("system", "SYS"), Message("user", "turn two")]
FRAME = Frame(jpeg=b"\xff\xd8\xffjpeg", width=64, height=40, t=0.0)

posix_only = pytest.mark.skipif(sys.platform == "win32", reason="POSIX ownership checks")


@pytest.fixture(autouse=True)
def _hide_system_clis(monkeypatch):
    real = claude_cli.trusted_cli.candidate_dirs
    monkeypatch.setattr(claude_cli.trusted_cli, "candidate_dirs", lambda home: [d for d in real(home) if d.startswith(str(home))])


@pytest.fixture
def claude(tmp_path):
    if sys.platform == "win32":
        pytest.skip("POSIX ownership checks")
    exe = tmp_path / "bin" / "claude"
    exe.parent.mkdir()
    settings = tmp_path / "stub-settings.json"
    log = tmp_path / "claude.jsonl"
    exe.write_text(
        f"#!{sys.executable}\nimport json, os, runpy\n"
        f"os.environ.update(json.load(open({str(settings)!r}, encoding='utf-8')))\n"
        f"runpy.run_path({str(STUB)!r}, run_name='__main__')\n",
        encoding="utf-8",
    )
    exe.chmod(exe.stat().st_mode | stat.S_IXUSR)

    counter = tmp_path / "turn.counter"

    def mode(value, **extra):
        settings.write_text(
            json.dumps(
                {
                    "CLAUDE_STUB_LOG": str(log),
                    "CLAUDE_STUB_MODE": value,
                    "CLAUDE_STUB_COUNTER": str(counter),
                    **extra,
                }
            ),
            encoding="utf-8",
        )

    mode("lines")

    def entries():
        return [json.loads(line) for line in log.read_text(encoding="utf-8").splitlines()] if log.exists() else []

    return SimpleNamespace(exe=str(exe), log=log, entries=entries, home=tmp_path, mode=mode)


def provider_for(claude, **kw):
    cfg = Config(provider="claude-cli:haiku", claude_bin=claude.exe, data_dir=str(claude.home / "data"))
    p = get_provider("claude-cli:haiku", cfg)
    p._status_fn = lambda _: "signed-in"
    for k, v in kw.items():
        setattr(p, k, v)
    return p


def collect(provider, messages=MSGS, images=()):
    async def go():
        try:
            return "".join([c async for c in provider.stream(messages, images=images)])
        finally:
            await claude_cli.close_all()

    return asyncio.run(go())


def proc_lines(claude):
    return [e for e in claude.entries() if e.get("argv") and "-p" in e["argv"]]


@posix_only
def test_find_claude_trusts_home_install(tmp_path):
    from freefall.providers.trusted_cli import find_binary

    exe = tmp_path / "home/.local/bin/claude"
    exe.parent.mkdir(parents=True)
    exe.write_text("#!/bin/sh\n", encoding="utf-8")
    exe.chmod(0o755)
    home = tmp_path / "home"
    assert find_binary("claude", config_attr="claude_bin", env_var="FREEFALL_CLAUDE_BIN", home=home) == str(exe)


def test_stream_yields_text_chunks(claude):
    text = collect(provider_for(claude))
    assert "press cmd+t" in text and "done" in text


def test_image_in_user_payload(claude):
    async def go():
        p = provider_for(claude)
        try:
            async for _ in p.stream(MSGS, images=(FRAME,)):
                pass
        finally:
            await claude_cli.close_all()

    asyncio.run(go())
    inputs = [e["in"] for e in claude.entries() if "in" in e]
    assert inputs and inputs[-1]["message"]["content"][0]["type"] == "image"


def test_turns_do_not_share_input(claude):
    claude.mode("lines", CLAUDE_STUB_LINES=json.dumps([["one\n"], ["two\n"]]))
    p = provider_for(claude)
    assert "one" in collect(p, MSGS)
    assert "two" in collect(p, MSGS2)
    inputs = [e["in"] for e in claude.entries() if e.get("in", {}).get("message")]
    assert len(inputs) == 2
    assert inputs[0]["message"]["content"][-1]["text"] == "turn one"
    assert inputs[1]["message"]["content"][-1]["text"] == "turn two"


def test_warm_spare_hides_start(claude):
    claude.mode("lines", CLAUDE_STUB_START_MS="800")

    async def go():
        p = provider_for(claude)
        await p.warm("SYS")
        t0 = asyncio.get_running_loop().time()
        async for _ in p.stream(MSGS):
            pass
        elapsed = asyncio.get_running_loop().time() - t0
        await claude_cli.close_all()
        return elapsed

    elapsed = asyncio.run(asyncio.wait_for(go(), 4))
    assert elapsed < 2.5
    procs = proc_lines(claude)
    ins = [e for e in claude.entries() if "in" in e]
    assert len(procs) == 2
    assert ins
    used = [e for e in procs if e["pid"] == ins[0]["pid"]]
    assert used and used[0]["argv"][-1] == "SYS"


def test_close_leaves_no_live_child(claude):
    collect(provider_for(claude))
    assert claude_cli._LIVE_PIDS == set()


def test_tool_use_fails_closed(claude):
    claude.mode("tool")
    with pytest.raises(ProviderError, match="tool"):
        collect(provider_for(claude))


def test_signed_out_fails(claude):
    claude.mode("signed-out")
    with pytest.raises(ProviderError, match="not signed in"):
        collect(provider_for(claude))


def test_env_has_no_anthropic_keys(claude, monkeypatch):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "sk-ant-test")
    monkeypatch.setenv("ANTHROPIC_AUTH_TOKEN", "tok")
    collect(provider_for(claude))
    for e in claude.entries():
        if "env" in e:
            assert "ANTHROPIC_API_KEY" not in e["env"]
            assert "ANTHROPIC_AUTH_TOKEN" not in e["env"]


def test_missing_binary_plain_error():
    p = get_provider("claude-cli:haiku", Config(claude_bin="/no/such/claude"))
    with pytest.raises(ProviderError, match="trusted Claude CLI"):
        collect(p)


def test_stream_does_not_check_the_session(claude):
    calls = {"n": 0}

    def status(_path):
        calls["n"] += 1
        return "signed-in"

    p = provider_for(claude)
    p._status_fn = status
    assert "press cmd+t" in collect(p)
    assert calls["n"] == 0


def test_warm_checks_the_session_once(claude):
    calls = {"n": 0}

    def status(_path):
        calls["n"] += 1
        return "signed-in"

    async def go():
        first = provider_for(claude)
        second = provider_for(claude)
        first._status_fn = status
        second._status_fn = status
        await first.warm("SYS")
        async for _ in second.stream(MSGS):
            pass
        await second.warm("SYS")
        await claude_cli.close_all()

    asyncio.run(asyncio.wait_for(go(), 3))
    assert calls["n"] == 1


def test_warm_reports_a_missing_session(claude):
    async def go():
        p = provider_for(claude)
        p._status_fn = lambda _path: "signed-out"
        try:
            await p.warm("SYS")
        finally:
            await claude_cli.close_all()

    with pytest.raises(ProviderError, match="not signed in"):
        asyncio.run(asyncio.wait_for(go(), 3))


def test_message_stop_does_not_wait_for_result(claude):
    claude.mode("delay-result")

    async def go():
        p = provider_for(claude)
        t0 = asyncio.get_running_loop().time()
        text = "".join([chunk async for chunk in p.stream(MSGS)])
        elapsed = asyncio.get_running_loop().time() - t0
        await claude_cli.close_all()
        return text, elapsed

    text, elapsed = asyncio.run(asyncio.wait_for(go(), 2))
    assert "press cmd+t" in text
    assert elapsed < 1


def test_closing_the_turn_does_not_wait(claude):
    claude.mode("sticky")

    async def go():
        p = provider_for(claude)
        t0 = asyncio.get_running_loop().time()
        async for _ in p.stream(MSGS):
            pass
        streamed = asyncio.get_running_loop().time() - t0
        t1 = asyncio.get_running_loop().time()
        await claude_cli.close_all()
        return streamed, asyncio.get_running_loop().time() - t1

    streamed, closed = asyncio.run(asyncio.wait_for(go(), 2))
    assert streamed < 1
    assert closed < 0.5


def test_refill_survives_the_turn(claude):
    async def go():
        p = provider_for(claude)
        async for _ in p.stream(MSGS):
            pass
        pool = p._pool()
        found = False
        for _ in range(50):
            spare = pool.spares.get("SYS")
            if spare is not None and spare.proc.returncode is None and not spare._abandoned:
                found = True
                break
            await asyncio.sleep(0.02)
        await claude_cli.close_all()
        return found

    assert asyncio.run(asyncio.wait_for(go(), 3))


def test_two_instruction_variants_keep_the_newest(claude):
    async def go():
        p = provider_for(claude)
        await p.warm("ONE")
        await p.warm("TWO")
        await p.warm("THREE")
        keys = set(p._pool().spares)
        async for _ in p.stream([Message("system", "TWO"), Message("user", "turn one")]):
            pass
        ins = [e for e in claude.entries() if "in" in e]
        two = [e for e in proc_lines(claude) if e["argv"][-1] == "TWO"]
        await claude_cli.close_all()
        return keys, ins, two

    keys, ins, two = asyncio.run(asyncio.wait_for(go(), 3))
    assert keys == {"TWO", "THREE"}
    assert ins and ins[0]["pid"] in {e["pid"] for e in two}


def test_thinking_deltas_are_ignored(claude):
    claude.mode("thinking")
    assert "press cmd+t" in collect(provider_for(claude))


def test_error_before_message_stop_fails(claude):
    claude.mode("error-event")
    with pytest.raises(ProviderError, match="Claude error") as caught:
        collect(provider_for(claude))
    assert "boom" not in str(caught.value)


def test_abandoned_stream_leaves_no_child(claude):
    claude.mode("hang")

    async def go():
        p = provider_for(claude)
        agen = p.stream(MSGS)

        async def pull():
            async for _ in agen:
                pass

        task = asyncio.create_task(pull())
        await asyncio.sleep(0.05)
        task.cancel()
        try:
            await task
        except asyncio.CancelledError:
            pass
        await claude_cli.close_all()
        return set(claude_cli._LIVE_PIDS)

    assert asyncio.run(asyncio.wait_for(go(), 2)) == set()


def test_max_tokens_does_not_respawn_the_spare(claude):
    async def go():
        p = provider_for(claude)
        await p.warm("SYS")
        async for _ in p.stream(MSGS, max_tokens=1):
            pass
        await claude_cli.close_all()

    asyncio.run(asyncio.wait_for(go(), 3))
    procs = proc_lines(claude)
    ins = [e for e in claude.entries() if "in" in e]
    assert len(procs) == 2
    assert ins
    used = [e for e in procs if e["pid"] == ins[0]["pid"]]
    assert used and used[0]["argv"][-1] == "SYS"
    assert any("CLAUDE_CODE_MAX_OUTPUT_TOKENS" in e.get("env", []) for e in claude.entries())


def test_default_model_is_haiku():
    assert claude_cli.ClaudeCliProvider("").model == "haiku"


def test_workdir_is_not_home(claude):
    collect(provider_for(claude))
    home = Path.home().resolve()
    cwds = [Path(e["cwd"]).resolve() for e in claude.entries() if e.get("cwd")]
    assert cwds
    assert all(cwd != home for cwd in cwds)