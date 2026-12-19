"""Trusted CLI discovery shared by plan providers (Codex, Claude, Cursor)."""

from __future__ import annotations

import os
from glob import glob
from pathlib import Path
from typing import Any

_TRUSTED_GIDS = {0, 80}
_SYSTEM_PATH = ["/usr/bin", "/bin", "/usr/sbin", "/sbin"]


def ownership_issue() -> str | None:
    if not hasattr(os, "getuid"):
        return (
            "Freefall could not find a trusted CLI because file ownership checks "
            "are unavailable on this platform. Choose another provider."
        )
    return None


def candidate_dirs(home: Path) -> list[str]:
    dirs = [
        str(home / ".local/bin"),
        "/opt/homebrew/bin",
        "/usr/local/bin",
        str(home / ".npm-global/bin"),
        str(home / ".bun/bin"),
        str(home / ".volta/bin"),
        str(home / ".cargo/bin"),
    ]
    dirs += sorted(glob(str(home / ".nvm/versions/node/*/bin")), reverse=True)
    return dirs


def safe_owner(path: Path) -> bool:
    if ownership_issue():
        return False
    try:
        st = path.stat()
    except OSError:
        return False
    if st.st_uid not in (0, os.getuid()) or st.st_mode & 0o002:
        return False
    return not (st.st_mode & 0o020) or st.st_gid in _TRUSTED_GIDS


def trusted_executable(path: str | Path) -> str | None:
    p = Path(path)
    if not p.is_absolute():
        return None
    try:
        real = p.resolve(strict=True)
    except (OSError, RuntimeError):
        return None
    if not real.is_file() or not os.access(real, os.X_OK):
        return None
    if all(safe_owner(x) for x in {p.parent, real, real.parent}):
        return str(p)
    return None


def path_dirs(env: dict[str, str]) -> list[str]:
    try:
        cwd = os.path.realpath(os.getcwd())
    except OSError:
        cwd = None
    out = []
    for entry in env.get("PATH", "").split(os.pathsep):
        if not entry or not os.path.isabs(entry) or os.path.realpath(entry) == cwd:
            continue
        out.append(entry)
    return out


def find_binary(
    name: str,
    *,
    config: Any = None,
    config_attr: str,
    env_var: str,
    env: dict[str, str] | None = None,
    home: Path | None = None,
    candidates: Any = None,
) -> str | None:
    if ownership_issue():
        return None
    env = os.environ if env is None else env
    explicit = (getattr(config, config_attr, "") or env.get(env_var) or "").strip()
    if explicit:
        p = os.path.expanduser(explicit)
        return trusted_executable(p) if os.path.isabs(p) else None
    # ChatGPT tests replace chatgpt._candidate_dirs. Same function when unset.
    lookup = candidates or candidate_dirs
    seen: set[str] = set()
    for folder in [*lookup(home or Path.home()), *path_dirs(env)]:
        if folder in seen or not safe_owner(Path(folder)):
            continue
        seen.add(folder)
        found = trusted_executable(os.path.join(folder, name))
        if found:
            return found
    return None