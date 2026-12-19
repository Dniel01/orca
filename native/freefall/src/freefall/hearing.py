"""Correct misheard names before the engine decides.

The comparison is local. A reviewer, when one is passed, sees only this order
and the few close names. It never sees the rest of the Mac.
"""

from __future__ import annotations

import json
import os
import re
import sys
import time
import unicodedata
from dataclasses import dataclass
from pathlib import Path

VOCAB_FILE = "vocabulario.json"
CLEAR = 0.82
DOUBT = 0.70
TIE = 0.03
MAX_CANDIDATES = 6
MAX_PAIRS = 400

_STOP = {
    "a", "al", "abre", "abrir", "app", "aplicacion", "de", "el", "en", "ir",
    "la", "las", "los", "lleva", "my", "open", "para", "por", "the", "un",
    "una", "vamos", "ve", "favor",
}
_OPEN = re.compile(r"^(?:abre|abrir|open|ve a|ir a|vamos a|lleva a)\b")
_POLITE = re.compile(
    r"^(?:por favor[, ]*|please[, ]*|oye[, ]*|freefall[, ]*)+",
)


@dataclass(frozen=True)
class HearingQuestion:
    prompt: str
    options: tuple[str, str]
    heard: str


@dataclass(frozen=True)
class HearingResult:
    text: str
    question: HearingQuestion | None = None
    candidates: tuple[str, ...] = ()
    doubt: bool = False
    ms: float = 0.0
    local_ms: float = 0.0


def fold(text: str) -> str:
    value = unicodedata.normalize("NFD", text.casefold())
    return "".join(ch for ch in value if unicodedata.category(ch) != "Mn")


def sound(text: str) -> str:
    """A small Spanish-friendly key: c/k/q, b/v, s/z and a silent h."""
    raw = fold(text)
    out: list[str] = []
    i = 0
    while i < len(raw):
        ch = raw[i]
        nxt = raw[i + 1] if i + 1 < len(raw) else ""
        if ch == "h":
            i += 1
            continue
        if ch == "c" and nxt == "h":
            out.append("x")
            i += 2
            continue
        if ch == "l" and nxt == "l":
            out.append("y")
            i += 2
            continue
        if ch == "q" and nxt == "u":
            out.append("k")
            i += 2
            continue
        if ch == "g" and nxt == "u" and i + 2 < len(raw) and raw[i + 2] in "ei":
            out.append("g")
            i += 2
            continue
        if ch in "ckq":
            out.append("s" if ch == "c" and nxt in "ei" else "k")
        elif ch == "z":
            out.append("s")
        elif ch == "v":
            out.append("b")
        elif ch == "x":
            out.append("ks")
        elif ch == "y":
            out.append("i")
        elif ch == "w":
            out.append("u")
        elif ch.isalpha():
            out.append(ch)
        i += 1
    return "".join(out)


def _distance(a: str, b: str, limit: int | None = None) -> int:
    if a == b:
        return 0
    if not a:
        return len(b)
    if not b:
        return len(a)
    if limit is not None and abs(len(a) - len(b)) > limit:
        return limit + 1
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        cur = [i]
        row_min = i
        for j, cb in enumerate(b, 1):
            # Band: a cell more than `limit` off the diagonal cannot change the answer.
            if limit is not None and abs(i - j) > limit:
                cur.append(limit + 1)
                continue
            val = min(cur[-1] + 1, prev[j] + 1, prev[j - 1] + (ca != cb))
            cur.append(val)
            if val < row_min:
                row_min = val
        if limit is not None and row_min > limit:
            return limit + 1
        prev = cur
    return prev[-1]


def _ratio(a: str, b: str) -> float:
    if a == b:
        return 1.0
    if not a or not b:
        return 0.0
    widest = max(len(a), len(b))
    limit = int((1.0 - DOUBT) * widest)
    dist = _distance(a, b, limit)
    if dist > limit:
        return 0.0
    return 1.0 - dist / widest


def similarity(a: str, b: str) -> float:
    return max(_ratio(fold(a), fold(b)), _ratio(sound(a), sound(b)))


@dataclass(frozen=True)
class _Name:
    display: str
    folded: str
    sounded: str
    words: tuple[str, ...]
    word_sounds: tuple[str, ...]
    head_folded: str
    head_sounded: str


@dataclass(frozen=True)
class _Book:
    by_len: dict[int, tuple[_Name, ...]]
    by_sound_len: dict[int, tuple[_Name, ...]]
    by_first_len: dict[int, tuple[_Name, ...]]
    by_first_sound_len: dict[int, tuple[_Name, ...]]


_CATALOG: dict[tuple[str, ...], _Book] = {}


def _band(length: int) -> range:
    """Lengths that can still score at the doubt line."""
    if length <= 0:
        return range(0)
    low = int(length * DOUBT + 0.999)
    high = int(length / DOUBT)
    return range(low, high + 1)


def _catalog(names: list[str]) -> _Book:
    key = tuple(names)
    hit = _CATALOG.get(key)
    if hit is not None:
        return hit
    by_len: dict[int, list[_Name]] = {}
    by_sound_len: dict[int, list[_Name]] = {}
    by_first_len: dict[int, list[_Name]] = {}
    by_first_sound_len: dict[int, list[_Name]] = {}
    for name in names:
        folded = fold(name)
        words = tuple(folded.split())
        sounds = tuple(sound(word) for word in name.split())
        head_words = words[:-1]
        spoken = sound(name)
        prepared = _Name(
            name,
            folded,
            spoken,
            words,
            sounds,
            " ".join(head_words),
            sound(" ".join(head_words)) if head_words else "",
        )
        by_len.setdefault(len(folded), []).append(prepared)
        by_sound_len.setdefault(len(spoken), []).append(prepared)
        if words:
            by_first_len.setdefault(len(words[0]), []).append(prepared)
            by_first_sound_len.setdefault(len(sounds[0]) if sounds else 0, []).append(prepared)
    if len(_CATALOG) > 8:
        _CATALOG.clear()
    book = _Book(
        {size: tuple(rows) for size, rows in by_len.items()},
        {size: tuple(rows) for size, rows in by_sound_len.items()},
        {size: tuple(rows) for size, rows in by_first_len.items()},
        {size: tuple(rows) for size, rows in by_first_sound_len.items()},
    )
    _CATALOG[key] = book
    return book


def _close_len(a: str, b: str) -> bool:
    if not a or not b:
        return False
    return abs(len(a) - len(b)) / max(len(a), len(b)) <= (1.0 - DOUBT)


def _pair_score(a_fold: str, a_sound: str, b_fold: str, b_sound: str) -> float:
    if a_fold == b_fold or a_sound == b_sound:
        return 1.0
    best = _ratio(a_fold, b_fold) if _close_len(a_fold, b_fold) else 0.0
    if _close_len(a_sound, b_sound):
        best = max(best, _ratio(a_sound, b_sound))
    return best


def _first_can_carry(q_words: tuple[str, ...], q_sounds: tuple[str, ...], name: _Name) -> bool:
    """False when the first word is so far that the average cannot reach a doubt."""
    if not q_words or not name.words:
        return False
    if _pair_score(q_words[0], q_sounds[0], name.words[0], name.word_sounds[0]) > 0:
        return True
    if len(q_words) <= 1:
        return False
    return (len(q_words) - 1) / len(q_words) - 0.02 >= DOUBT


def _phrase_prepared(
    q_fold: str,
    q_sound: str,
    q_words: tuple[str, ...],
    q_sounds: tuple[str, ...],
    name: _Name,
) -> float:
    # A longer span ("kodex y") must not swallow the extra word into a shorter name.
    if len(q_words) > len(name.words):
        return 0.0
    best = _pair_score(q_fold, q_sound, name.folded, name.sounded)
    if len(q_words) > 1 and len(q_words) == len(name.words) and _first_can_carry(q_words, q_sounds, name):
        total = sum(
            _pair_score(a, sa, b, sb)
            for a, b, sa, sb in zip(q_words, name.words, q_sounds, name.word_sounds)
        )
        best = max(best, total / len(q_words))
    if len(q_words) >= 1 and len(name.words) == len(q_words) + 1 and _first_can_carry(q_words, q_sounds, name):
        total = sum(
            _pair_score(a, sa, b, sb)
            for a, b, sa, sb in zip(q_words, name.words[:-1], q_sounds, name.word_sounds[:-1])
        )
        head = _pair_score(q_fold, q_sound, name.head_folded, name.head_sounded)
        best = max(best, total / len(q_words) - 0.02, head - 0.02)
    return best


def vocab_path(data_dir: str | Path | None = None) -> Path:
    """Dani's pairs. On this Mac they live with the rest of Freefall's data."""
    if sys.platform == "darwin":
        return Path.home() / "Library/Application Support/Freefall" / VOCAB_FILE
    folder = Path(data_dir).expanduser() if data_dir else Path.home() / ".freefall"
    return folder / VOCAB_FILE


def load_vocab(path: str | Path | None = None) -> list[tuple[str, str]]:
    file = Path(path) if path else vocab_path()
    try:
        data = json.loads(file.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return []
    rows = data.get("pairs") if isinstance(data, dict) else None
    if not isinstance(rows, list):
        return []
    out: list[tuple[str, str]] = []
    for row in rows:
        if not isinstance(row, dict):
            continue
        heard = row.get("heard")
        correct = row.get("correct")
        if isinstance(heard, str) and isinstance(correct, str) and heard.strip() and correct.strip():
            out.append((heard.strip(), correct.strip()))
    return out[-MAX_PAIRS:]


def save_pair(heard: str, correct: str, path: str | Path | None = None) -> None:
    left = heard.strip()
    right = correct.strip()
    if not left or not right or fold(left) == fold(right):
        return
    file = Path(path) if path else vocab_path()
    pairs = [(h, c) for h, c in load_vocab(file) if fold(h) != fold(left)]
    pairs.append((left, right))
    file.parent.mkdir(parents=True, exist_ok=True)
    body = json.dumps({"pairs": [{"heard": h, "correct": c} for h, c in pairs[-MAX_PAIRS:]]}, ensure_ascii=False)
    tmp = file.with_suffix(".json.tmp")
    tmp.write_text(body, encoding="utf-8")
    os.replace(tmp, file)


def app_names(roots: list[Path] | None = None) -> list[str]:
    """Display names from the usual app folders, including subfolders."""
    if roots is None:
        home = Path.home()
        roots = [Path("/Applications"), Path("/System/Applications"), home / "Applications"]
    names: list[str] = []
    seen: set[str] = set()
    for root in roots:
        if not root.is_dir():
            continue
        for dirpath, dirnames, _files in os.walk(root):
            kept = []
            for dirname in dirnames:
                if dirname.endswith(".app"):
                    name = dirname[:-4].strip()
                    key = fold(name)
                    if name and key not in seen:
                        seen.add(key)
                        names.append(name)
                else:
                    kept.append(dirname)
            dirnames[:] = kept
    return names


def _tokens(text: str) -> list[tuple[int, int, str]]:
    return [(m.start(), m.end(), m.group()) for m in re.finditer(r"\S+", text)]


def _open_order(text: str) -> bool:
    cleaned = _POLITE.sub("", fold(text)).strip()
    return _OPEN.match(cleaned) is not None


def _prompt(a: str, b: str, language: str) -> str:
    if language.startswith("en"):
        return f"{a} or {b}?"
    return f"¿{a} o {b}?"


def _candidates(
    book: _Book,
    q_fold: str,
    q_sound: str,
    q_words: tuple[str, ...],
    q_sounds: tuple[str, ...],
) -> list[_Name]:
    """Names a span can still reach: similar length, or one extra word."""
    found: list[_Name] = []
    seen: set[str] = set()
    first_fold_lengths = set(_band(len(q_words[0]))) if q_words else set()
    first_sound_lengths = set(_band(len(q_sounds[0]))) if q_sounds else set()

    def add(name: _Name) -> None:
        if name.display in seen or not name.words or len(q_words) > len(name.words):
            return
        # The first word has to be able to belong to this name. Otherwise a long
        # app title of about the same size burns a comparison it cannot win.
        if q_words and (
            len(name.words[0]) not in first_fold_lengths
            and len(name.word_sounds[0]) not in first_sound_lengths
        ):
            return
        seen.add(name.display)
        found.append(name)

    for length in _band(len(q_fold)):
        for name in book.by_len.get(length, ()):
            add(name)
    for length in _band(len(q_sound)):
        for name in book.by_sound_len.get(length, ()):
            add(name)
    if not q_words:
        return found
    # Same count, or one extra word ("bisual estudio" covers "Visual Studio Code").
    # Only names whose first word can still match, so the long tail stays out.
    wanted = {len(q_words), len(q_words) + 1}
    for length in first_fold_lengths:
        for name in book.by_first_len.get(length, ()):
            if len(name.words) in wanted:
                add(name)
    for length in first_sound_lengths:
        for name in book.by_first_sound_len.get(length, ()):
            if len(name.words) in wanted:
                add(name)
    return found


def _rank(span: str, names: list[str]) -> list[tuple[float, float, str, bool]]:
    """Score, then spelling, so a sound-twin like Codecs waits behind Codex."""
    q_fold = fold(span)
    q_words = tuple(q_fold.split())
    q_sound = sound(span)
    q_sounds = tuple(sound(word) for word in span.split())
    ranked: list[tuple[float, float, str, bool]] = []
    for name in _candidates(_catalog(names), q_fold, q_sound, q_words, q_sounds):
        exact = name.folded == q_fold
        if exact:
            ranked.append((1.0, 1.0, name.display, True))
            continue
        if not _first_can_carry(q_words, q_sounds, name) and not _close_len(q_fold, name.folded):
            continue
        score = _phrase_prepared(q_fold, q_sound, q_words, q_sounds, name)
        if score < DOUBT:
            continue
        spelling = _ratio(q_fold, name.folded) if _close_len(q_fold, name.folded) else 0.0
        ranked.append((score, spelling, name.display, False))
    ranked.sort(key=lambda row: (-row[0], -row[1], row[2].casefold()))
    return ranked


@dataclass
class _Hit:
    start: int
    end: int
    heard: str
    kind: str  # clear, tie, doubt
    replacement: str = ""
    options: tuple[str, str] = ()
    candidates: tuple[str, ...] = ()


def _consider(span: str, names: list[str], vocab: list[tuple[str, str]]) -> tuple[str, str, tuple[str, ...]]:
    """kind, replacement or empty, candidates or the two tied names."""
    for heard, correct in vocab:
        if fold(heard) == fold(span):
            return "clear", correct, ()
    ranked = _rank(span, names)
    if not ranked:
        return "none", "", ()
    best = ranked[0]
    second = ranked[1] if len(ranked) > 1 else (0.0, 0.0, "", False)
    if best[3]:
        if second[3]:
            return "tie", "", (best[2], second[2])
        return "clear", best[2], ()
    close = tuple(
        name for score, _spelling, name, _exact in ranked if score >= DOUBT and score >= best[0] - 0.12
    )
    if best[0] >= CLEAR and (second[0] <= best[0] - 0.08 or second[0] < DOUBT):
        return "clear", best[2], ()
    if (
        best[0] >= CLEAR - 0.02
        and second[0] >= CLEAR - 0.02
        and best[0] - second[0] <= TIE
    ):
        return "tie", "", (best[2], second[2])
    if best[0] >= DOUBT:
        return "doubt", "", close[:MAX_CANDIDATES]
    return "none", "", ()


def local_correct(
    text: str,
    names: list[str],
    vocab: list[tuple[str, str]] | None = None,
    *,
    language: str = "es",
) -> HearingResult:
    """Rewrite clear names. A tie on an open order becomes a two-name question."""
    started = time.perf_counter()
    pairs = vocab or []
    tokens = _tokens(text)
    hits: list[_Hit] = []
    for size in range(1, 5):
        for index in range(0, len(tokens) - size + 1):
            window = tokens[index : index + size]
            span = text[window[0][0] : window[-1][1]]
            if all(fold(piece[2]) in _STOP for piece in window):
                continue
            if len(fold(span)) < 4 and not any(fold(h) == fold(span) for h, _c in pairs):
                continue
            kind, replacement, extra = _consider(span, names, pairs)
            if kind == "none":
                continue
            hit = _Hit(window[0][0], window[-1][1], span, kind)
            if kind == "clear" and fold(replacement) == fold(span):
                continue
            if kind == "clear":
                hit.replacement = replacement
            elif kind == "tie":
                hit.options = (extra[0], extra[1]) if len(extra) >= 2 else ()
            else:
                hit.candidates = extra
            hits.append(hit)
    hits.sort(key=lambda hit: (-(hit.end - hit.start), hit.start))
    chosen: list[_Hit] = []
    for hit in hits:
        if any(not (hit.end <= old.start or hit.start >= old.end) for old in chosen):
            continue
        chosen.append(hit)
    question = None
    if _open_order(text):
        for hit in chosen:
            if hit.kind == "tie" and hit.options:
                question = HearingQuestion(
                    _prompt(hit.options[0], hit.options[1], language),
                    hit.options,
                    hit.heard,
                )
                break
    pieces: list[str] = []
    cursor = 0
    doubt = False
    candidates: list[str] = []
    if question is None:
        for hit in sorted(chosen, key=lambda item: item.start):
            if hit.kind == "clear":
                pieces.append(text[cursor : hit.start])
                pieces.append(hit.replacement)
                cursor = hit.end
            else:
                doubt = True
                for name in hit.candidates or hit.options:
                    if name not in candidates:
                        candidates.append(name)
        pieces.append(text[cursor:])
    elapsed = (time.perf_counter() - started) * 1000
    return HearingResult(
        "".join(pieces) if question is None else text,
        question,
        tuple(candidates[:MAX_CANDIDATES]),
        doubt,
        elapsed,
        elapsed,
    )


def accept_review(order: str, line: str, candidates: list[str]) -> str | None:
    """The model's line, or None when it added words that were not candidates."""
    cleaned = line.strip().splitlines()[0].strip().strip("\"'") if line.strip() else ""
    if not cleaned or len(cleaned) > 180 or any(ord(ch) < 32 for ch in cleaned):
        return None
    allowed = {fold(word) for word in re.findall(r"\S+", order)}
    allowed.update(fold(name) for name in candidates)
    allowed.update(_STOP)
    for word in re.findall(r"\S+", cleaned):
        if fold(word) not in allowed:
            return None
    return cleaned


def correct(
    text: str,
    names: list[str],
    vocab: list[tuple[str, str]] | None = None,
    *,
    reviewer=None,
    language: str = "es",
) -> HearingResult:
    """Local pass, then the reviewer only when a name is still in doubt."""
    started = time.perf_counter()
    outcome = local_correct(text, names, vocab, language=language)
    if outcome.question is not None or not outcome.doubt or reviewer is None or not outcome.candidates:
        return outcome
    try:
        line = reviewer(outcome.text, list(outcome.candidates))
    except Exception:
        line = None
    accepted = accept_review(outcome.text, line, list(outcome.candidates)) if isinstance(line, str) else None
    if not accepted:
        elapsed = (time.perf_counter() - started) * 1000
        return HearingResult(outcome.text, None, (), False, elapsed, outcome.local_ms)
    again = local_correct(accepted, names, vocab, language=language)
    elapsed = (time.perf_counter() - started) * 1000
    if again.question is not None:
        return HearingResult(again.text, again.question, (), False, elapsed, outcome.local_ms)
    return HearingResult(again.text, None, (), False, elapsed, outcome.local_ms)


def claude_review(order: str, candidates: list[str], model: str = "haiku") -> str | None:
    """One short `claude` call. Only this order and these names leave the Mac."""
    import subprocess
    import tempfile

    from .providers.claude_cli import child_env, find_claude

    binary = find_claude()
    if not binary:
        return None
    chosen = "sonnet" if model == "sonnet" else "haiku"
    names = ", ".join(candidates[:MAX_CANDIDATES])
    prompt = (
        "Corrige solo los nombres mal oídos de esta orden. "
        "Responde con una sola línea: la orden corregida.\n"
        f"Orden: {order}\n"
        f"Candidatos: {names}\n"
        "No expliques nada."
    )
    try:
        done = subprocess.run(
            [
                binary, "-p", "--model", chosen, "--tools", "",
                "--strict-mcp-config", "--setting-sources", "",
                "--no-session-persistence", prompt,
            ],
            cwd=tempfile.gettempdir(),
            capture_output=True,
            text=True,
            timeout=12,
            env=child_env(binary),
            check=False,
        )
    except (OSError, subprocess.TimeoutExpired):
        return None
    if done.returncode != 0:
        return None
    return done.stdout.strip() or None
