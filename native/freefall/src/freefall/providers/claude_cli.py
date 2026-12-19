"""Claude plan provider through the user's own `claude` CLI (stream-json)."""

from __future__ import annotations

import asyncio
import atexit
import base64
import json
import os
import re
import subprocess
import tempfile
from collections import OrderedDict, deque
from pathlib import Path
from typing import Any, AsyncIterator, Callable, Sequence

from .base import Delta, Frame, Message, ProviderError, StreamTiming, ToolSpec
from . import trusted_cli

SIGN_IN_HINT = "Run `claude login` in Terminal and sign in to your Claude account."
INSTALL_HINT = (
    "Freefall could not find a trusted Claude CLI. Install it yourself, sign in with `claude login`, "
    "or set claude_bin / FREEFALL_CLAUDE_BIN to its absolute path."
)
_PLAN_LIMIT = re.compile(r"rate.?limit|usage.?limit|plan.?limit|out of extra usage|limit reached", re.I)

_ENV_KEEP = {
    "HOME",
    "USER",
    "LOGNAME",
    "SHELL",
    "TMPDIR",
    "LANG",
    "TERM",
    "CLAUDE_CONFIG_DIR",
    "SSL_CERT_FILE",
    "SSL_CERT_DIR",
    "HTTPS_PROXY",
    "HTTP_PROXY",
    "NO_PROXY",
    "ALL_PROXY",
    "https_proxy",
    "http_proxy",
    "no_proxy",
    "all_proxy",
    "__CF_USER_TEXT_ENCODING",
}
_LIVE_PIDS: set[int] = set()


@atexit.register
def _kill_leftovers() -> None:
    for pid in list(_LIVE_PIDS):
        try:
            os.kill(pid, 15)
        except OSError:
            pass


def find_claude(config: Any = None, env: dict[str, str] | None = None, home: Path | None = None) -> str | None:
    return trusted_cli.find_binary(
        "claude",
        config=config,
        config_attr="claude_bin",
        env_var="FREEFALL_CLAUDE_BIN",
        env=env,
        home=home,
    )


def child_env(claude: str, env: dict[str, str] | None = None, home: Path | None = None) -> dict[str, str]:
    env = os.environ if env is None else env
    out = {
        k: v
        for k, v in env.items()
        if (k in _ENV_KEEP or k.startswith("LC_"))
        and not k.startswith("ANTHROPIC_")
        and not k.startswith("CLAUDE_API_")
    }
    folders = [
        os.path.dirname(claude),
        os.path.dirname(os.path.realpath(claude)),
        *trusted_cli.candidate_dirs(home or Path.home()),
        *trusted_cli._SYSTEM_PATH,
    ]
    path: list[str] = []
    for f in folders:
        if f not in path and os.path.isdir(f) and trusted_cli.safe_owner(Path(f)):
            path.append(f)
    out["PATH"] = os.pathsep.join(path)
    out["MAX_THINKING_TOKENS"] = "0"
    return out


def _run(argv: list[str], timeout: float = 15, env: dict[str, str] | None = None) -> subprocess.CompletedProcess | None:
    try:
        return subprocess.run(
            argv,
            capture_output=True,
            text=True,
            timeout=timeout,
            stdin=subprocess.DEVNULL,
            env=env,
        )
    except (OSError, subprocess.SubprocessError):
        return None


def auth_status(claude: str, run: Callable[..., Any] = None) -> str:
    run = run or (lambda argv: _run(argv, env=child_env(argv[0])))
    r = run([claude, "auth", "status"])
    if r is None:
        return "unknown"
    text = f"{r.stdout or ''}\n{r.stderr or ''}"
    start, end = text.find("{"), text.rfind("}")
    try:
        data = json.loads(text[start : end + 1]) if start >= 0 < end else None
    except ValueError:
        return "unknown"
    if not isinstance(data, dict) or not isinstance(data.get("loggedIn"), bool):
        return "unknown"
    return "signed-in" if data["loggedIn"] else "signed-out"


def claude_error(message: str, raw: str = "") -> str:
    low = raw.lower()
    if _PLAN_LIMIT.search(raw):
        return f"{message}: your Claude plan limit looks exhausted; try again later or pick another model."
    if "not logged in" in low or "sign in" in low or "login" in low:
        return f"{message}: the Claude CLI is not signed in. {SIGN_IN_HINT}"
    if message:
        return message
    return "the Claude CLI returned an error"


def launch_argv(claude: str, model: str, system: str) -> list[str]:
    argv = [
        claude,
        "-p",
        "--input-format",
        "stream-json",
        "--output-format",
        "stream-json",
        "--verbose",
        "--include-partial-messages",
        "--model",
        model,
        "--tools",
        "",
        "--strict-mcp-config",
        "--setting-sources",
        "",
        "--no-session-persistence",
        "--system-prompt",
        system,
    ]
    return argv


def build_user_line(messages: Sequence[Message], images: Sequence[Frame]) -> dict:
    content: list[dict] = []
    for f in images:
        media = "image/jpeg" if f.jpeg[:3] == b"\xff\xd8\xff" else "image/png"
        content.append(
            {
                "type": "image",
                "source": {"type": "base64", "media_type": media, "data": base64.b64encode(f.jpeg).decode()},
            }
        )
    convo = [m for m in messages if m.role != "system" and m.content]
    if len(convo) == 1:
        text = convo[0].content
    else:
        text = "\n\n".join(f"[{m.role}]\n{m.content}" for m in convo)
    content.append({"type": "text", "text": text or "Look at the screen and choose the next commands."})
    return {"type": "user", "message": {"role": "user", "content": content}}


def system_prompt(messages: Sequence[Message]) -> str:
    return "\n\n".join(m.content for m in messages if m.role == "system" and m.content)


_MAX_SPARES = 2
_OPEN = True
_REAPS: set[asyncio.Task] = set()
_POOLS: dict[tuple, "_SparePool"] = {}
_INSTANCES: set["ClaudeCliProvider"] = set()
_IGNORED_DELTAS = frozenset({None, "text_delta", "input_json_delta", "thinking_delta", "signature_delta"})


async def _close_subprocess(proc: asyncio.subprocess.Process) -> None:
    """Close the pipes while the loop is still open, so a later collection does not touch it."""
    if proc.stdin is not None:
        try:
            proc.stdin.close()
        except (BrokenPipeError, ConnectionResetError, OSError, RuntimeError):
            pass
        try:
            await proc.stdin.wait_closed()
        except (BrokenPipeError, ConnectionResetError, OSError, RuntimeError):
            pass
    transport = getattr(proc, "_transport", None)
    if transport is not None:
        try:
            transport.close()
        except (OSError, RuntimeError):
            pass
    await asyncio.sleep(0)


def _drop_task_result(task: asyncio.Task) -> None:
    if task.cancelled():
        return
    task.exception()


class _TurnProcess:
    def __init__(self, proc: asyncio.subprocess.Process, argv: list[str], system: str, model: str):
        self.proc = proc
        self.argv = argv
        self.system = system
        self.model = model
        self._err: deque[str] = deque(maxlen=20)
        self._err_task: asyncio.Task | None = None
        self._abandoned = False

    async def start_stderr(self) -> None:
        if self.proc.stderr:
            self._err_task = asyncio.create_task(self._drain_stderr())

    async def _drain_stderr(self) -> None:
        assert self.proc.stderr
        while line := await self.proc.stderr.readline():
            self._err.append(line.decode("utf-8", "replace").rstrip())

    def abandon(self) -> None:
        """Stop the process without waiting. A tracked task reaps it."""
        if self._abandoned:
            return
        self._abandoned = True
        p = self.proc
        if p.returncode is None:
            try:
                p.kill()
            except (ProcessLookupError, OSError):
                pass
        task = asyncio.create_task(self._reap())
        _REAPS.add(task)
        task.add_done_callback(_REAPS.discard)

    async def _reap(self) -> None:
        p = self.proc
        try:
            await p.wait()
        except (ProcessLookupError, OSError):
            pass
        await _close_subprocess(p)
        if self._err_task and not self._err_task.done():
            self._err_task.cancel()
        if self._err_task:
            try:
                await self._err_task
            except (asyncio.CancelledError, Exception):
                pass
        _LIVE_PIDS.discard(p.pid)


class _SparePool:
    """Spares shared by every provider with the same binary, model and folder.

    Warm-up and the first turn are different provider objects, so a spare kept
    on one instance would never be used. At most two instructions (with and
    without the element table); the oldest is dropped.
    """

    def __init__(self, bin: str, model: str, workdir: str, factory: Any):
        self.bin = bin
        self.model = model
        self.workdir = workdir
        self.factory = factory
        self.spares: OrderedDict[str, _TurnProcess] = OrderedDict()
        self.inflight: dict[str, asyncio.Task] = {}
        self.jobs: set[asyncio.Task] = set()
        self.actives: set[_TurnProcess] = set()
        self.lock = asyncio.Lock()
        self.auth_task: asyncio.Task | None = None
        self.auth_state = ""
        self.max_tokens: int | None = None


class ClaudeCliProvider:
    supports_images = True
    supports_audio_in = False
    coordinate_space = "pixels"

    def __init__(
        self,
        model: str,
        *,
        claude_bin: str | None = None,
        workdir: str | None = None,
        transport_factory: Callable[[list[str], str, dict[str, str]], Any] | None = None,
        turn_timeout_s: float = 90.0,
        status_fn: Callable[[str], str] | None = None,
        max_output_tokens: int = 0,
    ):
        self.model = model or "haiku"
        self.name = f"claude-cli:{self.model}"
        self.claude_bin = claude_bin
        self.workdir = workdir
        self._factory = transport_factory
        self.turn_timeout_s = turn_timeout_s
        self._status_fn = status_fn or auth_status
        self._max_output_tokens = int(max_output_tokens or 0)
        self.timing = StreamTiming()
        self._active: _TurnProcess | None = None

    def _ensure_bin(self) -> str:
        if not self.claude_bin:
            raise ProviderError(trusted_cli.ownership_issue() or INSTALL_HINT)
        return self.claude_bin

    def _cwd(self) -> str:
        """An empty private folder. Never the home directory."""
        if self.workdir:
            path = Path(self.workdir).expanduser()
            try:
                if path.resolve() == Path.home().resolve():
                    path = Path(tempfile.mkdtemp(prefix="freefall-claude-"))
                    path.chmod(0o700)
                    self.workdir = str(path)
                    return self.workdir
            except OSError:
                pass
            path.mkdir(mode=0o700, parents=True, exist_ok=True)
            self.workdir = str(path)
            return self.workdir
        path = Path(tempfile.mkdtemp(prefix="freefall-claude-"))
        path.chmod(0o700)
        self.workdir = str(path)
        return self.workdir

    def _pool(self) -> _SparePool:
        cwd = self._cwd()
        key = (self.claude_bin or "", self.model, cwd, id(self._factory) if self._factory else 0)
        pool = _POOLS.get(key)
        if pool is None:
            pool = _SparePool(self.claude_bin or "", self.model, cwd, self._factory)
            _POOLS[key] = pool
        if pool.max_tokens is None and self._max_output_tokens:
            pool.max_tokens = self._max_output_tokens
        return pool

    def _env(self, pool: _SparePool) -> dict[str, str]:
        env = child_env(self._ensure_bin())
        # One value for every child of this pool, so a spare is never thrown
        # away because a turn asked for a different max_tokens.
        if pool.max_tokens:
            env["CLAUDE_CODE_MAX_OUTPUT_TOKENS"] = str(pool.max_tokens)
        return env

    async def _spawn_one(self, system: str) -> _TurnProcess:
        pool = self._pool()
        argv = launch_argv(self._ensure_bin(), self.model, system)
        proc = None
        try:
            if self._factory:
                proc = self._factory(argv, pool.workdir, self._env(pool))
                if asyncio.iscoroutine(proc):
                    proc = await proc
            else:
                proc = await asyncio.create_subprocess_exec(
                    *argv,
                    cwd=pool.workdir,
                    env=self._env(pool),
                    stdin=asyncio.subprocess.PIPE,
                    stdout=asyncio.subprocess.PIPE,
                    stderr=asyncio.subprocess.PIPE,
                    limit=32 * 1024 * 1024,
                )
        except asyncio.CancelledError:
            if proc is not None and getattr(proc, "pid", None):
                _LIVE_PIDS.add(proc.pid)
                _TurnProcess(proc, argv, system, self.model).abandon()
            raise
        except OSError as exc:
            raise ProviderError(f"could not start the Claude CLI ({exc.strerror or exc})") from exc
        _LIVE_PIDS.add(proc.pid)
        turn = _TurnProcess(proc, argv, system, self.model)
        try:
            await turn.start_stderr()
        except asyncio.CancelledError:
            turn.abandon()
            raise
        return turn

    async def _spawn_and_store(self, system: str) -> None:
        if not _OPEN:
            return
        turn: _TurnProcess | None = None
        try:
            turn = await self._spawn_one(system)
            if not _OPEN:
                turn.abandon()
                return
            pool = self._pool()
            async with pool.lock:
                current = pool.spares.get(system)
                if current is not None and current.proc.returncode is None and not current._abandoned:
                    turn.abandon()
                    pool.spares.move_to_end(system)
                    return
                if current is not None:
                    current.abandon()
                    pool.spares.pop(system, None)
                while len(pool.spares) >= _MAX_SPARES:
                    _, old = pool.spares.popitem(last=False)
                    old.abandon()
                pool.spares[system] = turn
                turn = None
        except asyncio.CancelledError:
            if turn is not None:
                turn.abandon()
            raise
        except Exception:
            if turn is not None:
                turn.abandon()
            raise

    def _ensure_fill(self, pool: _SparePool, system: str) -> asyncio.Task:
        task = pool.inflight.get(system)
        if task is None or task.done():
            task = asyncio.create_task(self._spawn_and_store(system))
            pool.inflight[system] = task

            def _done(finished: asyncio.Task, s: str = system, p: _SparePool = pool) -> None:
                if p.inflight.get(s) is finished:
                    p.inflight.pop(s, None)
                _drop_task_result(finished)

            task.add_done_callback(_done)
        return task

    async def _fill(self, system: str) -> None:
        pool = self._pool()
        async with pool.lock:
            spare = pool.spares.get(system)
            if spare is not None and spare.proc.returncode is None and not spare._abandoned:
                pool.spares.move_to_end(system)
                return
            task = self._ensure_fill(pool, system)
        try:
            await asyncio.shield(task)
        except asyncio.CancelledError:
            raise
        except Exception:
            return

    def _schedule_refill(self, system: str) -> None:
        """Start the next spare and keep the task. A turn never cancels it."""
        pool = self._pool()
        task = asyncio.create_task(self._fill(system))
        pool.jobs.add(task)
        task.add_done_callback(pool.jobs.discard)

    async def _auth_once(self) -> None:
        """Session check for warm-up only. Two warms share one check."""
        pool = self._pool()
        async with pool.lock:
            if pool.auth_state == "signed-in":
                return
            task = pool.auth_task
            if task is None or task.done():
                if task is not None and not task.cancelled():
                    try:
                        if task.result() == "signed-in":
                            pool.auth_state = "signed-in"
                            return
                    except Exception:
                        pass
                pool.auth_task = asyncio.create_task(asyncio.to_thread(self._status_fn, self._ensure_bin()))
                task = pool.auth_task
        try:
            state = await asyncio.shield(task)
        except asyncio.CancelledError:
            raise
        if state != "signed-in":
            async with pool.lock:
                if pool.auth_task is task:
                    pool.auth_task = None
            raise ProviderError(f"the Claude CLI is not signed in. {SIGN_IN_HINT}")
        async with pool.lock:
            pool.auth_state = "signed-in"

    async def warm(self, system: str = "") -> None:
        await self._auth_once()
        await self._fill(system)

    async def _take(self, system: str) -> _TurnProcess:
        pool = self._pool()
        async with pool.lock:
            spare = pool.spares.pop(system, None)
            task = None if spare is not None else pool.inflight.get(system)
            if task is not None and task.done():
                task = None
        if spare is not None and spare.proc.returncode is None and not spare._abandoned:
            return spare
        if spare is not None:
            spare.abandon()
        if task is not None:
            try:
                await asyncio.shield(task)
            except Exception:
                pass
            async with pool.lock:
                spare = pool.spares.pop(system, None)
            if spare is not None and spare.proc.returncode is None and not spare._abandoned:
                return spare
            if spare is not None:
                spare.abandon()
        return await self._spawn_one(system)

    async def stream(
        self,
        messages: list[Message],
        *,
        images: Sequence[Frame] = (),
        tools: Sequence[ToolSpec] = (),
        max_tokens: int = 800,
    ) -> AsyncIterator[str]:
        del tools, max_tokens  # the pool's token cap is fixed; a turn must not respawn the spare
        self.timing = StreamTiming()
        self._ensure_bin()
        system = system_prompt(messages)
        turn = await self._take(system)
        pool = self._pool()
        pool.actives.add(turn)
        self._active = turn
        self._schedule_refill(system)
        offset = 0
        try:
            line = json.dumps(build_user_line(messages, images), separators=(",", ":")) + "\n"
            assert turn.proc.stdin
            turn.proc.stdin.write(line.encode())
            await turn.proc.stdin.drain()
            self.timing.mark_headers()
            deadline = asyncio.get_running_loop().time() + self.turn_timeout_s
            async for chunk in self._read_turn(turn, deadline):
                self.timing.mark_token()
                yield Delta(chunk, offset, 0)
                offset += len(chunk)
        finally:
            self._active = None
            pool.actives.discard(turn)
            if not turn._abandoned:
                turn.abandon()
        self.timing.mark_done()

    async def _read_turn(self, turn: _TurnProcess, deadline: float) -> AsyncIterator[str]:
        assert turn.proc.stdout
        while True:
            if deadline - asyncio.get_running_loop().time() <= 0:
                raise ProviderError(f"the Claude turn took longer than {self.turn_timeout_s:.0f} s")
            try:
                async with asyncio.timeout_at(deadline):
                    raw = await turn.proc.stdout.readline()
            except TimeoutError as exc:
                raise ProviderError(f"the Claude turn took longer than {self.turn_timeout_s:.0f} s") from exc
            if not raw:
                raise ProviderError("the Claude CLI stopped mid-turn")
            try:
                msg = json.loads(raw)
            except ValueError:
                continue
            if not isinstance(msg, dict):
                continue
            kind = msg.get("type")
            if kind == "error":
                err = msg.get("error")
                text = err.get("message") if isinstance(err, dict) else str(err or "")
                raise ProviderError(claude_error("Claude error", text))
            if kind == "result":
                if msg.get("is_error"):
                    raise ProviderError(claude_error("Claude error", str(msg.get("result") or msg.get("error") or "")))
                return
            if kind != "stream_event":
                continue
            event = msg.get("event") or {}
            if not isinstance(event, dict):
                continue
            ev = event.get("type")
            if ev == "message_stop":
                return
            if ev == "error":
                err = event.get("error")
                text = err.get("message") if isinstance(err, dict) else str(err or "")
                raise ProviderError(claude_error("Claude error", text))
            if ev == "content_block_start":
                block = event.get("content_block") or {}
                if block.get("type") not in (None, "text", "thinking"):
                    raise ProviderError(
                        "Claude tried to use a tool, which Freefall does not allow; the step was stopped"
                    )
            if ev == "content_block_delta":
                delta = event.get("delta") or {}
                if delta.get("type") == "text_delta" and delta.get("text"):
                    yield str(delta["text"])
                elif delta.get("type") not in _IGNORED_DELTAS:
                    raise ProviderError(
                        "Claude tried to use a tool, which Freefall does not allow; the step was stopped"
                    )


async def close_all() -> None:
    """Stop spare and active Claude CLI children (tests, shutdown)."""
    global _OPEN
    _OPEN = False
    try:
        tasks: list[asyncio.Task] = []
        turns: list[_TurnProcess] = []
        for pool in list(_POOLS.values()):
            for task in list(pool.inflight.values()) + list(pool.jobs):
                if task and not task.done():
                    task.cancel()
                    tasks.append(task)
            if pool.auth_task and not pool.auth_task.done():
                pool.auth_task.cancel()
                tasks.append(pool.auth_task)
            turns.extend(pool.spares.values())
            turns.extend(pool.actives)
            pool.spares.clear()
            pool.actives.clear()
            pool.inflight.clear()
        _POOLS.clear()
        _INSTANCES.clear()
        for turn in turns:
            turn.abandon()
        if tasks:
            await asyncio.gather(*tasks, return_exceptions=True)
        if _REAPS:
            await asyncio.gather(*list(_REAPS), return_exceptions=True)
        for pid in list(_LIVE_PIDS):
            try:
                os.kill(pid, 9)
            except OSError:
                pass
        if _REAPS:
            await asyncio.gather(*list(_REAPS), return_exceptions=True)
        _LIVE_PIDS.clear()
    finally:
        _OPEN = True


def create(model: str, config: Any) -> ClaudeCliProvider:
    data_dir = Path(getattr(config, "data_dir", "") or Path.home() / ".freefall").expanduser()
    p = ClaudeCliProvider(
        model,
        claude_bin=find_claude(config),
        workdir=str(data_dir / "claude-workdir"),
        max_output_tokens=int(getattr(config, "max_tokens", 0) or 0),
    )
    _INSTANCES.add(p)
    return p