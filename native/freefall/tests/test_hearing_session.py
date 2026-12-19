"""A dictated order is corrected before the engine decides what to open."""

import asyncio

from freefall.config import Config
from freefall.server.session import Session

APPS = ["Codex", "Safari", "Notes", "Visual Studio Code"]


def _session(names):
    session = Session(Config())
    session.hearing_names = list(names)
    session._hearing_ready = True
    seen = []

    def start_instant(text, intent, mode=None, decider=None, user=False):
        seen.append((text, intent.kind, intent.text))
        return {"task_id": 1, "title": text}

    session.start_instant = start_instant
    return session, seen


def test_a_spoken_order_opens_the_corrected_name():
    async def run():
        session, seen = _session(APPS)
        await session.start("abre kodex", user=True, spoken=True)
        await session.start("abre sapari", user=True, spoken=True)
        assert seen == [
            ("abre Codex", "open", "Codex"),
            ("abre Safari", "open", "Safari"),
        ]

    asyncio.run(run())


def test_two_close_apps_ask_and_do_not_open():
    async def run():
        session, seen = _session(["Codex", "Codecs", "Safari"])
        events = []

        async def emit(kind, **data):
            events.append((kind, data))

        session.emit = emit
        result = await session.start("abre kodex", user=True, spoken=True)
        assert result is None
        assert seen == []
        assert events[0][0] == "hearing.choice"
        assert events[0][1]["options"] == ["Codex", "Codecs"]
        assert events[0][1]["prompt"] == "¿Codex o Codecs?"

    asyncio.run(run())


def test_typed_text_is_left_as_written():
    async def run():
        session, seen = _session(APPS)
        await session.start("abre kodex", user=True, spoken=False)
        assert seen[0][0] == "abre kodex"

    asyncio.run(run())
