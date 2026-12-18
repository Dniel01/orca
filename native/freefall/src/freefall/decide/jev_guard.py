"""Jev with a short timeout. A failed call uses the offline decider and the turn goes on.

The safety gate asks the user when a decider answers with nothing usable.
This wrapper never does that for Jev: it returns the offline answers instead.
A fallback is never more permissive than those offline answers.
"""

from __future__ import annotations

import asyncio
import json
import math
import os
import tempfile
from time import perf_counter

from .local import LocalDecider

STATUS_ENV = "FREEFALL_DECISION_STATUS"
INVALID_KEY = "jev-key-invalid"


def choose_decider(use_jev: bool, key: str, accepted) -> str:
    """`jev` only with the switch, a key, and TypeSafe already accepted."""
    text = key.strip() if isinstance(key, str) else ""
    names = list(accepted or [])
    if use_jev and text and "TypeSafe" in names:
        return "jev"
    return "local"


def invalid_key(exc: BaseException) -> bool:
    status = getattr(getattr(exc, "response", None), "status_code", None)
    return status in (401, 403)


def _finite(value, low: float, high: float) -> bool:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return False
    return math.isfinite(value) and low <= value <= high


def readable(questions, answers) -> bool:
    if not isinstance(answers, list) or len(answers) != len(questions):
        return False
    by_name = {}
    for answer in answers:
        name = getattr(answer, "name", None)
        if not isinstance(name, str) or name in by_name:
            return False
        by_name[name] = answer
    for question in questions:
        answer = by_name.get(question.name)
        if answer is None or getattr(answer, "kind", None) != question.kind:
            return False
        if question.kind == "score":
            if not _finite(getattr(answer, "score", None), 0, (question.levels or 5) - 1):
                return False
        elif question.kind == "predicate":
            if not _finite(getattr(answer, "probability", None), 0, 1):
                return False
        elif question.kind == "choice":
            if getattr(answer, "choice", None) not in (question.options or []):
                return False
        else:
            return False
    return True


def _risk_score(questions, answers) -> float | None:
    if not answers:
        return None
    wanted = {question.name: question for question in questions if question.kind == "score"}
    for answer in answers:
        question = wanted.get(getattr(answer, "name", None))
        if question is None:
            continue
        score = getattr(answer, "score", None)
        if _finite(score, 0, (question.levels or 5) - 1):
            return float(score)
    return None


def publish_decision(ms: float, problem: str | None, path: str | None = None) -> None:
    target = path if path is not None else os.environ.get(STATUS_ENV) or ""
    if not target:
        return
    body = json.dumps(
        {"lastDecisionMs": round(float(ms), 3), "problem": problem},
        separators=(",", ":"),
    )
    directory = os.path.dirname(os.path.abspath(target)) or "."
    fd, tmp = tempfile.mkstemp(prefix=".ff-decision-", dir=directory)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as handle:
            handle.write(body)
        os.replace(tmp, target)
    except Exception:
        try:
            os.unlink(tmp)
        except OSError:
            pass


class GuardedJev:
    LIMIT_S = 0.5

    def __init__(self, inner, *, limit_s: float = LIMIT_S, local=None, status_path: str | None = None):
        self.inner = inner
        self.limit_s = limit_s
        self.local = local or LocalDecider()
        self.status_path = status_path
        self.name = getattr(inner, "name", "jev")

    def __getattr__(self, name):
        return getattr(self.inner, name)

    async def _fallback(self, questions, remote, *, text, images, state):
        local = await self.local.decide(questions, text=text, images=images, state=state)
        remote_score = _risk_score(questions, remote)
        if remote_score is None:
            return local
        for answer, question in zip(local, questions, strict=True):
            if question.kind == "score" and question.name == "risk" and answer.score is not None:
                answer.score = max(answer.score, remote_score)
        return local

    async def decide(self, questions, *, text="", images=(), state=None):
        start = perf_counter()
        remote = None
        problem = None
        try:
            async with asyncio.timeout(self.limit_s):
                remote = await self.inner.decide(questions, text=text, images=images, state=state)
        except Exception as exc:
            elapsed = (perf_counter() - start) * 1000
            if invalid_key(exc):
                problem = INVALID_KEY
            publish_decision(elapsed, problem, self.status_path)
            return await self._fallback(questions, None, text=text, images=images, state=state)
        elapsed = (perf_counter() - start) * 1000
        if not readable(questions, remote):
            publish_decision(elapsed, None, self.status_path)
            return await self._fallback(questions, remote, text=text, images=images, state=state)
        publish_decision(elapsed, None, self.status_path)
        return remote
