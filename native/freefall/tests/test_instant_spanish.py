"""Instant commands in Spanish."""

import pytest

from freefall import instant


@pytest.mark.parametrize(
    "text, kind, extra",
    [
        ("baja", "scroll", dict(dy=360)),
        ("baja un poco", "scroll", dict(dy=120)),
        ("sube", "scroll", dict(dy=-360)),
        ("sube un poco", "scroll", dict(dy=-120)),
        ("baja una página", "scroll", dict(pages=1.0)),
        ("sube una pagina", "scroll", dict(pages=-1.0)),
        ("página siguiente", "scroll", dict(pages=1.0)),
        ("pagina anterior", "scroll", dict(pages=-1.0)),
        ("otra página", "scroll", dict(pages=1.0)),
        ("desplaza a la izquierda", "scroll", dict(dx=-360)),
        ("desplaza a la derecha", "scroll", dict(dx=360)),
        ("siguiente pestaña", "press", dict(keys=("control", "tab"))),
        ("pestaña anterior", "press", dict(keys=("control", "shift", "tab"))),
        ("acercar", "press", dict(keys=("cmd", "="))),
        ("alejar", "press", dict(keys=("cmd", "-"))),
        ("clic", "click", dict(count=1)),
        ("doble clic", "click", dict(count=2)),
        ("clic derecho", "click", dict(button="right")),
        ("haz clic aquí", "click", dict(count=1)),
        ("abre Safari", "open", dict(text="Safari")),
        ("escribe hola", "type", dict(text="hola")),
        ("por favor baja.", "scroll", dict(dy=360)),
        ("baja por favor", "scroll", dict(dy=360)),
        ("abre Safari, por favor", "open", dict(text="Safari")),
        ("acerca el zoom", "press", dict(keys=("cmd", "="))),
        ("aleja el zoom", "press", dict(keys=("cmd", "-"))),
        ("cambia de pestaña", "press", dict(keys=("control", "tab"))),
        ("cambiar de pestaña", "press", dict(keys=("control", "tab"))),
        ("dale clic", "click", dict(count=1)),
    ],
)
def test_spanish_matches(text, kind, extra):
    m = instant.match(text, platform="macos")
    assert m is not None and m.kind == kind
    for k, v in extra.items():
        assert getattr(m, k) == v


@pytest.mark.parametrize(
    "text",
    [
        "no bajes",
        "no bajar",
        "no sube",
        "no desplaza a la izquierda",
        "no abre Safari",
        "no escribe hola",
        "nunca bajes",
        "no me bajes",
        "por favor no bajes",
        "por favor, no bajes",
        "no bajes por favor",
        "escribe un correo a Ana",
        "abre la puerta de casa",
        "abre el correo y responde",
        "arriba del todo",
        "abajo del todo",
        "al principio",
        "al final",
        "ve arriba",
        "ve abajo",
    ],
)
def test_negated_spanish_never_runs(text):
    assert instant.match(text, platform="macos") is None


def test_quoted_escribe_stays_instant():
    m = instant.match('escribe "un correo a Ana"', platform="macos")
    assert m is not None and m.kind == "type" and m.text == "un correo a Ana"


def test_open_uses_the_name_macos_shows(monkeypatch):
    monkeypatch.setattr(instant, "_shown_app_name", lambda name: "Notas" if name == "Notes" else name)
    m = instant.match("abre Notes", platform="macos")
    assert m is not None and m.kind == "open" and m.text == "Notas"


def test_unknown_app_stays_an_open(monkeypatch):
    monkeypatch.setattr(instant, "_shown_app_name", lambda name: name)
    m = instant.match("abre AplicacionInventada", platform="macos")
    assert m is not None and m.kind == "open" and m.text == "AplicacionInventada"