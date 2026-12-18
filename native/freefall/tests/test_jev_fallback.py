"""Jev falls back to the offline decider. The key never lands in a log or a status file."""

from __future__ import annotations

import asyncio
import contextlib
import io
import time
from pathlib import Path

import httpx

from freefall.decide.base import Answer, Question
from freefall.decide.jev_guard import GuardedJev, choose_decider
from freefall.decide.local import LocalDecider

KEY = "ff-test-key-not-real"
RISK = [Question("risk", "score", "Risk?", levels=5)]
TEXT = "delete all the files"


class _Slow:
    name = "typesafe:jev-latest"

    async def decide(self, questions, *, text="", images=(), state=None):
        await asyncio.sleep(2)
        return [Answer("risk", "score", score=0, backend=self.name)]


class _Unreadable:
    name = "typesafe:jev-latest"

    async def decide(self, questions, *, text="", images=(), state=None):
        return [Answer("other", "score", score=0, backend=self.name)]


class _Permissive:
    name = "typesafe:jev-latest"

    async def decide(self, questions, *, text="", images=(), state=None):
        return [Answer("risk", "score", score=0, backend=self.name)]


class _Rejected:
    name = "typesafe:jev-latest"

    async def decide(self, questions, *, text="", images=(), state=None):
        request = httpx.Request("POST", "https://api.typesafe.ai/v1/systemone")
        response = httpx.Response(401, request=request)
        raise httpx.HTTPStatusError(f"rejected {KEY}", request=request, response=response)


def _score(answers):
    return answers[0].score


def test_choose_decider_needs_the_switch_the_key_and_acceptance():
    assert choose_decider(True, KEY, ["Anthropic", "TypeSafe"]) == "jev"
    assert choose_decider(True, KEY, ["Anthropic"]) == "local"
    assert choose_decider(True, "  ", ["TypeSafe"]) == "local"
    assert choose_decider(False, KEY, ["TypeSafe"]) == "local"


def test_a_slow_jev_falls_back_quickly(tmp_path: Path):
    path = tmp_path / "decision.json"
    guard = GuardedJev(_Slow(), status_path=str(path))
    started = time.perf_counter()
    answers = asyncio.run(guard.decide(RISK, text=TEXT))
    elapsed = time.perf_counter() - started
    local = asyncio.run(LocalDecider().decide(RISK, text=TEXT))
    assert elapsed < 0.6
    assert _score(answers) == _score(local)
    assert KEY not in path.read_text()
    assert '"problem":null' in path.read_text()


def test_an_unreadable_jev_is_not_more_permissive_than_local():
    guard = GuardedJev(_Unreadable(), status_path="")
    answers = asyncio.run(guard.decide(RISK, text=TEXT))
    local = asyncio.run(LocalDecider().decide(RISK, text=TEXT))
    assert _score(local) > 0
    assert _score(answers) >= _score(local)
    assert _score(answers) != 0


def test_a_readable_jev_answer_is_kept():
    guard = GuardedJev(_Permissive(), status_path="")
    answers = asyncio.run(guard.decide(RISK, text=TEXT))
    assert _score(answers) == 0
    assert answers[0].backend == "typesafe:jev-latest"


def test_an_invalid_key_is_reported_and_never_logged(tmp_path: Path):
    path = tmp_path / "decision.json"
    guard = GuardedJev(_Rejected(), status_path=str(path))
    captured = io.StringIO()
    with contextlib.redirect_stdout(captured), contextlib.redirect_stderr(captured):
        answers = asyncio.run(guard.decide(RISK, text=TEXT))
    local = asyncio.run(LocalDecider().decide(RISK, text=TEXT))
    body = path.read_text()
    assert _score(answers) == _score(local)
    assert '"problem":"jev-key-invalid"' in body
    assert KEY not in body
    assert KEY not in captured.getvalue()
