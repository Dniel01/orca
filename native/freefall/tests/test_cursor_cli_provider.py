"""`cursor-cli:` provider: cursor-agent ACP (stub only)."""

import asyncio
import json
import stat
import sys
from pathlib import Path
from types import SimpleNamespace

import pytest

from freefall.config import Config
from freefall.providers import cursor_cli, get_provider
from freefall.providers.base import Message, ProviderError
from freefall.types import Frame

STUB = Path(__file__).with_name("cursor_stub.py")
MSGS = [Message("system", "SYS"), Message("user", "hello")]
FRAME = Frame(jpeg=b"\xff\xd8\xffjpeg", width=64, height=40, t=0.0)


@pytest.fixture(autouse=True)
def _hide_system_clis(monkeypatch):
    real = cursor_cli.trusted_cli.candidate_dirs
    monkeypatch.setattr(cursor_cli.trusted_cli, "candidate_dirs", lambda home: [d for d in real(home) if d.startswith(str(home))])


@pytest.fixture
def cursor(tmp_path):
    if sys.platform == "win32":
        pytest.skip("POSIX ownership checks")
    exe = tmp_path / "bin" / "cursor-agent"
    exe.parent.mkdir()
    settings = tmp_path / "stub-settings.json"
    log = tmp_path / "cursor.jsonl"
    exe.write_text(
        f"#!{sys.executable}\nimport json, os, runpy\n"
        f"os.environ.update(json.load(open({str(settings)!r}, encoding='utf-8')))\n"
        f"runpy.run_path({str(STUB)!r}, run_name='__main__')\n",
        encoding="utf-8",
    )
    exe.chmod(exe.stat().st_mode | stat.S_IXUSR)

    def mode(value, **extra):
        settings.write_text(
            json.dumps({"CURSOR_STUB_LOG": str(log), "CURSOR_STUB_MODE": value, **extra}),
            encoding="utf-8",
        )

    mode("lines")

    def entries():
        return [json.loads(line) for line in log.read_text(encoding="utf-8").splitlines()] if log.exists() else []

    return SimpleNamespace(exe=str(exe), entries=entries, home=tmp_path, mode=mode)


def provider_for(cursor, model="composer-2.5-fast", **kw):
    spec = f"cursor-cli:{model}"
    cfg = Config(provider=spec, cursor_bin=cursor.exe, data_dir=str(cursor.home / "data"))
    p = get_provider(spec, cfg)
    for k, v in kw.items():
        setattr(p, k, v)
    return p


def _inbound(cursor):
    return [entry["in"] for entry in cursor.entries() if "in" in entry]


def _model_ids(cursor):
    return [
        entry["params"].get("modelId")
        for entry in _inbound(cursor)
        if entry.get("method") == "session/set_model"
    ]


def collect(provider, messages=MSGS, images=()):
    async def go():
        try:
            return "".join([c async for c in provider.stream(messages, images=images)])
        finally:
            await cursor_cli.close_all()

    return asyncio.run(go())


def test_stream_chunks(cursor):
    text = collect(provider_for(cursor))
    assert "press cmd+t" in text


def test_thought_chunks_ignored(cursor):
    collect(provider_for(cursor))
    methods = [e["in"]["method"] for e in cursor.entries() if "in" in e]
    assert "session/prompt" in methods


def test_warm_prepares_session(cursor):
    async def go():
        p = provider_for(cursor)
        cursor.mode("lines", CURSOR_STUB_START_MS="500")
        await p.warm()
        t0 = asyncio.get_running_loop().time()
        async for _ in p.stream(MSGS):
            pass
        await cursor_cli.close_all()
        return asyncio.get_running_loop().time() - t0

    assert asyncio.run(go()) < 0.45


def test_tool_call_fails_closed(cursor):
    cursor.mode("tool")
    with pytest.raises(ProviderError, match="tool"):
        collect(provider_for(cursor))


def test_signed_out(cursor):
    cursor.mode("signed-out")
    with pytest.raises(ProviderError, match="not signed in"):
        collect(provider_for(cursor))


def test_image_requires_capability(cursor):
    cursor.mode("lines", CURSOR_STUB_IMAGES="0")
    p = provider_for(cursor)

    async def go():
        try:
            async for _ in p.stream(MSGS, images=(FRAME,)):
                pass
        finally:
            await cursor_cli.close_all()

    with pytest.raises(ProviderError, match="does not accept images"):
        asyncio.run(go())


def test_close_leaves_no_live_process(cursor):
    collect(provider_for(cursor))
    assert cursor_cli._LIVE_PIDS == set()


def test_missing_binary():
    p = get_provider("cursor-cli:composer", Config(cursor_bin="/no/cursor-agent"))
    with pytest.raises(ProviderError, match="trusted Cursor CLI"):
        collect(p)


def test_argv_is_disable_trust_acp(cursor):
    collect(provider_for(cursor))
    argvs = [e["argv"] for e in cursor.entries() if "argv" in e]
    assert argvs
    assert argvs[0] == ["--disable-auto-update", "--trust", "acp"]


def test_startup_failure_names_the_cause(cursor):
    async def once(stderr):
        cursor.mode("lines", CURSOR_STUB_DIE="1", CURSOR_STUB_STDERR=stderr)
        p = provider_for(cursor)
        try:
            async for _ in p.stream(MSGS):
                pass
        finally:
            await cursor_cli.close_all()

    with pytest.raises(ProviderError, match="not signed in") as signed_out:
        asyncio.run(asyncio.wait_for(once("login failed RAWTOKEN"), 2))
    assert "RAWTOKEN" not in str(signed_out.value)

    with pytest.raises(ProviderError, match="trusted Cursor CLI") as missing:
        asyncio.run(asyncio.wait_for(once("not found RAWTOKEN"), 2))
    assert "RAWTOKEN" not in str(missing.value)

    with pytest.raises(ProviderError, match="failed to start") as other:
        asyncio.run(asyncio.wait_for(once("something else RAWTOKEN"), 2))
    assert "RAWTOKEN" not in str(other.value)


def test_prepare_is_not_cancelled(cursor):
    cursor.mode("lines", CURSOR_STUB_SESSION_MS="800")

    async def go():
        p = provider_for(cursor)
        await p.warm()
        t0 = asyncio.get_running_loop().time()
        async for _ in p.stream(MSGS):
            pass
        elapsed = asyncio.get_running_loop().time() - t0
        share = p._share()
        assert share.next_session is None
        for _ in range(40):
            if share.next_session is not None:
                break
            await asyncio.sleep(0.05)
        ready = share.next_session is not None
        await cursor_cli.close_all()
        return elapsed, ready

    elapsed, ready = asyncio.run(asyncio.wait_for(go(), 4))
    assert elapsed < 0.45
    assert ready


def test_close_does_not_wait_for_a_sticky_process(cursor):
    cursor.mode("sticky")

    async def go():
        p = provider_for(cursor)
        async for _ in p.stream(MSGS):
            pass
        t0 = asyncio.get_running_loop().time()
        await cursor_cli.close_all()
        return asyncio.get_running_loop().time() - t0

    assert asyncio.run(asyncio.wait_for(go(), 2)) < 0.5


def test_abandoned_stream_leaves_no_child(cursor):
    cursor.mode("hang")

    async def go():
        p = provider_for(cursor)

        async def pull():
            async for _ in p.stream(MSGS):
                pass

        task = asyncio.create_task(pull())
        await asyncio.sleep(0.05)
        task.cancel()
        try:
            await task
        except asyncio.CancelledError:
            pass
        await cursor_cli.close_all()
        return set(cursor_cli._LIVE_PIDS)

    assert asyncio.run(asyncio.wait_for(go(), 2)) == set()


def test_workdir_is_not_home(cursor):
    collect(provider_for(cursor))
    home = Path.home().resolve()
    cwds = [Path(e["cwd"]).resolve() for e in cursor.entries() if e.get("cwd")]
    news = [
        Path(e["in"]["params"]["cwd"]).resolve()
        for e in cursor.entries()
        if e.get("in", {}).get("method") == "session/new"
    ]
    assert cwds and news
    assert all(path != home for path in cwds + news)


def test_a_full_update_queue_still_yields_text(cursor):
    cursor.mode("flood")

    async def go():
        p = provider_for(cursor)
        try:
            return "".join([chunk async for chunk in p.stream(MSGS)])
        finally:
            await cursor_cli.close_all()

    text = asyncio.run(asyncio.wait_for(go(), 2))
    assert "press cmd+t" in text


def test_old_session_chunks_are_dropped(cursor):
    cursor.mode("stale")
    text = collect(provider_for(cursor))
    assert "GHOST" not in text
    assert "press cmd+t" in text


def test_two_connects_share_one_process(cursor):
    async def go():
        cfg = Config(provider="cursor-cli:composer", cursor_bin=cursor.exe, data_dir=str(cursor.home / "data"))
        first = get_provider("cursor-cli:composer", cfg)
        second = get_provider("cursor-cli:composer", cfg)
        await asyncio.gather(first._connect(), second._connect())
        await cursor_cli.close_all()

    asyncio.run(asyncio.wait_for(go(), 3))
    argvs = [e["argv"] for e in cursor.entries() if "argv" in e]
    assert argvs == [["--disable-auto-update", "--trust", "acp"]]


def test_create_registers_and_images_start_accepted(cursor):
    p = provider_for(cursor)
    assert p in cursor_cli._INSTANCES
    assert p.supports_images is True


def test_first_turn_sends_an_image(cursor):
    p = provider_for(cursor)
    assert p.supports_images is True
    collect(p, images=(FRAME,))
    prompts = [e["in"] for e in cursor.entries() if e.get("in", {}).get("method") == "session/prompt"]
    assert prompts
    assert any(block.get("type") == "image" for block in prompts[-1]["params"]["prompt"])


def test_permission_request_rejects_and_fails(cursor):
    cursor.mode("permission")

    async def go():
        p = provider_for(cursor)
        caught = None
        try:
            async for _ in p.stream(MSGS):
                pass
        except ProviderError as exc:
            caught = exc
            await asyncio.sleep(0.15)
        finally:
            await cursor_cli.close_all()
        return None if caught is None else str(caught)

    message = asyncio.run(asyncio.wait_for(go(), 3))
    assert message is not None and "permission" in message.lower()
    replies = [e["in"] for e in cursor.entries() if e.get("in", {}).get("id") == 9001]
    assert replies
    outcome = replies[0]["result"]["outcome"]
    assert outcome["outcome"] == "selected"
    assert outcome["optionId"] == "reject"


def test_ask_mode_before_every_turn(cursor):
    text = collect(provider_for(cursor))
    assert "press cmd+t" in text
    inbound = _inbound(cursor)
    prompted: set[str] = set()
    switched: set[str] = set()
    for entry in inbound:
        method = entry.get("method")
        if method == "session/set_mode":
            assert entry["params"]["modeId"] == "ask"
            switched.add(entry["params"]["sessionId"])
        elif method == "session/prompt":
            prompted.add(entry["params"]["sessionId"])
            assert entry["params"]["sessionId"] in switched
    assert prompted
    assert switched


def test_failed_mode_change_stops_the_turn(cursor):
    cursor.mode("mode-fail")
    with pytest.raises(ProviderError, match="ask"):
        collect(provider_for(cursor))
    methods = [entry.get("method") for entry in _inbound(cursor)]
    assert "session/prompt" not in methods
    assert "session/set_model" not in methods


def test_missing_ask_mode_stops_the_turn(cursor):
    cursor.mode("no-ask")
    with pytest.raises(ProviderError, match="no ask mode"):
        collect(provider_for(cursor))
    methods = [entry.get("method") for entry in _inbound(cursor)]
    assert "session/prompt" not in methods
    assert "session/set_mode" not in methods


def test_fast_suffix_becomes_the_bracket_id(cursor):
    text = collect(provider_for(cursor, model="composer-2.5-fast"))
    assert "press cmd+t" in text
    sent = _model_ids(cursor)
    assert sent
    assert set(sent) == {"composer-2.5[fast=true]"}


def test_unknown_model_names_the_request_only(cursor):
    with pytest.raises(ProviderError, match="not-in-cursor") as caught:
        collect(provider_for(cursor, model="not-in-cursor"))
    message = str(caught.value)
    assert "composer-2.5[fast=true]" not in message
    assert "availableModels" not in message
    assert "[" not in message
    assert "session/prompt" not in [entry.get("method") for entry in _inbound(cursor)]


def test_low_fast_picks_the_low_variant(cursor):
    collect(provider_for(cursor, model="grok-4.7-low-fast"))
    sent = _model_ids(cursor)
    assert sent
    assert set(sent) == {"grok-4.7[context=256k,reasoning_effort=low,fast=true]"}


def test_low_falls_back_to_the_listed_variant():
    only_high = [
        {"modelId": "grok-4.7[context=256k,reasoning_effort=high,fast=true]", "name": "Grok 4.7"},
    ]
    assert (
        cursor_cli.resolve_cursor_model("grok-4.7-low-fast", only_high)
        == "grok-4.7[context=256k,reasoning_effort=high,fast=true]"
    )


def test_exact_model_id_is_used_as_is():
    available = [{"modelId": "composer-2.5[fast=true]", "name": "Composer 2.5 Fast"}]
    assert cursor_cli.resolve_cursor_model("composer-2.5[fast=true]", available) == "composer-2.5[fast=true]"


def test_current_model_skips_set_model(cursor):
    cursor.mode("lines", CURSOR_STUB_CURRENT="composer-2.5[fast=true]")
    text = collect(provider_for(cursor, model="composer-2.5-fast"))
    assert "press cmd+t" in text
    methods = [entry.get("method") for entry in _inbound(cursor)]
    assert "session/set_mode" in methods
    assert "session/set_model" not in methods


def test_translation_is_reused_for_the_next_session(cursor):
    cursor.mode("lines", CURSOR_STUB_MODELS_ONCE="1")

    async def go():
        provider = provider_for(cursor, model="composer-2.5-fast")
        try:
            first = "".join([chunk async for chunk in provider.stream(MSGS)])
            second = "".join([chunk async for chunk in provider.stream(MSGS)])
            return first, second
        finally:
            await cursor_cli.close_all()

    first, second = asyncio.run(asyncio.wait_for(go(), 4))
    assert "press cmd+t" in first
    assert "press cmd+t" in second
    sent = _model_ids(cursor)
    assert len(sent) >= 2
    assert set(sent) == {"composer-2.5[fast=true]"}