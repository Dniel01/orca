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


# Names the quick open may compare against. "Notas" is here as the words that
# were said; the lookup only needs the whole phrase ("App Store", "App Notas").
_INSTALLED = ["Notes", "Notas", "Calculator", "Calculadora", "App Store", "Safari"]


@pytest.mark.parametrize(
    "text, name",
    [
        ("abre la app Notas", "Notas"),
        ("abre la aplicación Notas", "Notas"),
        ("abre la aplicación de Notas", "Notas"),
        ("abre la aplicacion de Notas", "Notas"),
        ("abre la app de Notas", "Notas"),
        ("abre el programa Calculadora", "Calculadora"),
        ("abre el programa de Calculadora", "Calculadora"),
        ("open the app Notes", "Notes"),
        ("open the application Notes", "Notes"),
        ("Open the app Notes.", "Notes"),
        ("abre App Store", "App Store"),
        ("abre la App Store", "App Store"),
        ("abre la app store", "app store"),
        ("open the App Store", "App Store"),
        ("open App Store", "App Store"),
    ],
)
def test_filler_before_an_app_name_is_dropped_unless_that_app_exists(text, name, monkeypatch):
    monkeypatch.setattr(instant, "_shown_app_name", lambda shown: shown)
    m = instant.match(text, platform="macos", apps=_INSTALLED)
    assert m == instant.Intent("open", text=name)
    assert instant.plan(m, 80, 40) == [f'open "{name}"']


def test_a_real_app_named_app_notas_keeps_those_words(monkeypatch):
    monkeypatch.setattr(instant, "_shown_app_name", lambda shown: shown)
    m = instant.match("abre la App Notas", platform="macos", apps=["App Notas", "Notas"])
    assert m == instant.Intent("open", text="App Notas")
    assert instant.plan(m, 80, 40) == ['open "App Notas"']


@pytest.mark.parametrize(
    "text",
    [
        "abre la puerta de casa",
        "abre la app Notas y escribe hola",
        "open the app Notes and type hello",
        "abre el programa",
        "abre la app",
    ],
)
def test_filler_does_not_swallow_a_task_or_an_empty_name(text):
    assert instant.match(text, platform="macos", apps=_INSTALLED) is None


def test_without_an_app_list_a_name_starting_with_app_is_left_whole(monkeypatch):
    monkeypatch.setattr(instant, "_shown_app_name", lambda shown: shown)
    monkeypatch.setattr(instant, "_installed_app_names", lambda: None)
    assert instant.match("abre App Store", platform="macos") == instant.Intent("open", text="App Store")
    assert instant.match("abre la app Notas", platform="macos") == instant.Intent("open", text="app Notas")


def test_the_installed_list_is_read_when_the_caller_does_not_pass_one(monkeypatch):
    monkeypatch.setattr(instant, "_shown_app_name", lambda shown: shown)
    monkeypatch.setattr(instant, "_installed_known", False)
    monkeypatch.setattr(instant, "_installed_names", None)

    def fake_names(roots=None):
        return ["App Store", "Notes"]

    monkeypatch.setattr("freefall.hearing.app_names", fake_names)
    assert instant.match("abre App Store", platform="macos") == instant.Intent("open", text="App Store")
    assert instant.match("abre la app Notas", platform="macos") == instant.Intent("open", text="Notas")


def test_an_empty_installed_scan_does_not_cut_app_store(monkeypatch):
    monkeypatch.setattr(instant, "_shown_app_name", lambda shown: shown)
    monkeypatch.setattr(instant, "_installed_known", False)
    monkeypatch.setattr(instant, "_installed_names", None)
    monkeypatch.setattr("freefall.hearing.app_names", lambda roots=None: [])
    assert instant._installed_app_names() is None
    assert instant.match("abre App Store", platform="macos") == instant.Intent("open", text="App Store")