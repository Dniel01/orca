"""Misheard app names are fixed before the engine acts."""

import time

from freefall.hearing import DOUBT, correct, local_correct, save_pair, similarity


APPS = ["Codex", "Safari", "Notes", "Visual Studio Code"]


def test_kodex_becomes_codex():
    done = correct("abre kodex", APPS)
    assert done.text == "abre Codex"
    assert done.question is None


def test_sapari_becomes_safari():
    done = correct("abre sapari", APPS)
    assert done.text == "abre Safari"
    assert done.question is None


def test_two_close_apps_ask_with_two_names():
    done = correct("abre kodex", ["Codex", "Codecs", "Safari"])
    assert done.question is not None
    assert done.question.options == ("Codex", "Codecs")
    assert done.question.prompt == "¿Codex o Codecs?"
    assert done.text == "abre kodex"


def test_a_saved_pair_wins_next_time(tmp_path):
    path = tmp_path / "vocabulario.json"
    save_pair("kodex", "Codex", path)
    from freefall.hearing import load_vocab

    done = correct("abre kodex", ["Codex", "Codecs"], load_vocab(path))
    assert done.text == "abre Codex"
    assert done.question is None


def test_visual_studio_is_heard_in_two_words():
    done = local_correct("abre bisual estudio", APPS)
    assert done.text == "abre Visual Studio Code"


def test_a_small_word_between_names_stays():
    done = local_correct("abre kodex y sapari", APPS)
    assert done.text == "abre Codex y Safari"


def test_local_compare_stays_under_30ms():
    names = [f"App Number {i}" for i in range(300)] + APPS
    sentence = "abre kodex y luego sapari por favor"
    local_correct(sentence, names)
    started = time.perf_counter()
    done = local_correct(sentence, names)
    assert (time.perf_counter() - started) * 1000 < 30
    assert done.local_ms < 30
    assert done.text == "abre Codex y luego Safari por favor"


def test_a_reviewer_sees_only_the_candidates():
    # Two edits away: close enough to ask, not close enough to change alone.
    seen = {}

    def review(order, candidates):
        seen["order"] = order
        seen["candidates"] = candidates
        return "abre Safari"

    done = correct("abre saffarii", ["Safari", "Notes"], reviewer=review)
    assert done.text == "abre Safari"
    assert seen["order"] == "abre saffarii"
    assert seen["candidates"] == ["Safari"]
    assert DOUBT <= similarity("saffarii", "Safari") < 0.82


def test_a_name_heard_right_is_not_a_question():
    done = correct("abre Codex", ["Codex", "Codecs", "Safari"])
    assert done.text == "abre Codex"
    assert done.question is None
