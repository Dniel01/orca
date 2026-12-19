"""The mascot's thought follows the order, then the app, else it thinks."""

import asyncio
import json

from freefall.activity_kind import activity_kind
from freefall.config import Config
from freefall.server.session import Session


def test_the_order_wins_over_the_app():
    assert activity_kind("arregla el fallo de la ficha", "Safari") == "debug"
    assert activity_kind("diseña la portada", "Xcode") == "design"
    assert activity_kind("planifica la semana", "Notes") == "plan"
    assert activity_kind("escribe la nota", "Chrome") == "write"
    assert activity_kind("busca el horario", "TextEdit") == "search"
    assert activity_kind("programa el botón", "Safari") == "code"


def test_the_app_is_the_fallback():
    assert activity_kind("haz esto", "Figma") == "design"
    assert activity_kind("haz esto", "Visual Studio Code") == "code"
    assert activity_kind("abre Safari", "") == "search"
    assert activity_kind("mira Notes", "") == "write"


def test_anything_unclear_thinks():
    assert activity_kind("hazlo") == "think"
    assert activity_kind("", "") == "think"
    assert activity_kind("continúa", "Calculator") == "think"


class _Socket:
    def __init__(self):
        self.sent = []

    async def send(self, msg):
        self.sent.append(json.loads(msg))


def test_working_tells_the_mascot_the_kind():
    async def run():
        ws = _Socket()
        session = Session(Config(), ws)
        task = session.tasks.add("escribe el acta", activate=True)
        session.current = task.id
        session.target_app = "Safari"
        await session.label("Working")
        data = ws.sent[-1]["data"]
        assert data["label"] == "Working"
        assert data["activityKind"] == "write"

        await session.label("Listening")
        assert "activityKind" not in ws.sent[-1]["data"]

    asyncio.run(run())
