"""What the mascot is doing while Freefall works.

The order is read first. The app is the fallback when the order does not say.
Anything that is still unclear is ``think``.
"""

from __future__ import annotations

import re

KINDS = ("design", "code", "debug", "think", "plan", "write", "search")

# Longer stems first, so "planifica" is planning and not a stray "plan".
_ORDER = (
    ("debug", ("depur", "debug", "fallo", "crash")),
    ("plan", ("planif", "plano", "roadmap")),
    ("design", ("diseñ", "design", "maqueta", "mockup")),
    ("search", ("busca", "googlea")),
    ("write", ("escrib", "redact")),
    ("code", ("programa", "implement", "compila", "script")),
)

# Whole words only. "code" must not match inside another word.
_WORDS = (
    ("debug", ("bug", "error")),
    ("plan", ("plan",)),
    ("search", ("search",)),
    ("write", ("write",)),
    ("code", ("code",)),
)

_APPS = (
    ("design", ("figma", "sketch", "photoshop", "illustrator", "canva", "pixelmator", "affinity")),
    ("code", ("xcode", "vscode", "cursor", "terminal", "iterm", "warp", "zed", "nova")),
    ("search", ("safari", "chrome", "firefox", "arc", "brave", "edge")),
    ("write", ("notes", "notas", "pages", "word", "textedit", "notion", "bear", "ulysses")),
    ("debug", ("console", "consola")),
)

_TOKEN = re.compile(r"[a-záéíóúüñ0-9.+-]+", re.IGNORECASE)


def _tokens(text: str) -> list[str]:
    return [m.group(0).lower() for m in _TOKEN.finditer(text or "")]


def _from_order(order: str) -> str | None:
    tokens = _tokens(order)
    blob = " ".join(tokens)
    for kind, stems in _ORDER:
        if any(stem in blob for stem in stems):
            return kind
    for kind, words in _WORDS:
        if any(word in tokens for word in words):
            return kind
    return None


def _from_app(name: str) -> str | None:
    tokens = set(_tokens(name))
    # "visual studio code" and "vs code" are one app, not the word "code" alone
    # in an order. A token "code" only counts here when the name is that app.
    if "code" in tokens and ({"visual", "studio", "vs"} & tokens or tokens == {"code"}):
        return "code"
    for kind, names in _APPS:
        if tokens & set(names):
            return kind
    return None


def activity_kind(order: str, app: str = "") -> str:
    """``design``, ``code``, ``debug``, ``think``, ``plan``, ``write`` or ``search``."""
    found = _from_order(order)
    if found:
        return found
    return _from_app(app) or _from_app(order) or "think"
