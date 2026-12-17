"""Cursor plan provider through `cursor-agent` ACP over stdio."""

from __future__ import annotations

import asyncio
import atexit
import base64
import json
import os
import re
import tempfile
from collections import deque
from pathlib import Path
from typing import Any, AsyncIterator, Callable, Sequence

from .base import Frame, Message, ProviderError, StreamTiming, ToolSpec
from . import trusted_cli

SIGN_IN_HINT = "Open Cursor and sign in, or run `cursor-agent login` in Terminal."
INSTALL_HINT = (
    "Freefall could not find a trusted Cursor CLI. Install cursor-agent, sign in, "
    "or set cursor_bin / FREEFALL_CURSOR_BIN to its absolute path."
)
_PLAN_LIMIT = re.compile(r"rate.?limit|usage.?limit|upgrade your plan|add a payment method", re.I)

_ENV_KEEP = {
    "HOME",
    "USER",
    "LOGNAME",
    "SHELL",
    "TMPDIR",
    "LANG",
    "TERM",
    "CURSOR_CONFIG_DIR",
    "XDG_CONFIG_HOME",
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
_PROTOCOL_VERSION = 1


@atexit.register
def _kill_leftovers() -> None:
    for pid in list(_LIVE_PIDS):
        try:
            os.kill(pid, 15)
        except OSError:
            pass


def find_cursor(config: Any = None, env: dict[str, str] | None = None, home: Path | None = None) -> str | None:
    return trusted_cli.find_binary(
        "cursor-agent",
        config=config,
        config_attr="cursor_bin",
        env_var="FREEFALL_CURSOR_BIN",
        env=env,
        home=home,
    )


def child_env(cursor: str, env: dict[str, str] | None = None, home: Path | None = None) -> dict[str, str]:
    env = os.environ if env is None else env
    out = {k: v for k, v in env.items() if k in _ENV_KEEP or k.startswith("LC_")}
    folders = [
        os.path.dirname(cursor),
        os.path.dirname(os.path.realpath(cursor)),
        *trusted_cli.candidate_dirs(home or Path.home()),
        *trusted_cli._SYSTEM_PATH,
    ]
    path: list[str] = []
    for f in folders:
        if f not in path and os.path.isdir(f) and trusted_cli.safe_owner(Path(f)):
            path.append(f)
    out["PATH"] = os.pathsep.join(path)
    return out


def startup_error(raw: str) -> str:
    """Why a Cursor process died at start, without the raw stderr text."""
    low = raw.lower()
    if any(part in low for part in ("auth", "login", "sign in", "sign-in", "not logged", "signed out")):
        return f"the Cursor CLI is not signed in. {SIGN_IN_HINT}"
    if any(part in low for part in ("not found", "permission denied", "operation not permitted", "no such file")):
        return INSTALL_HINT
    return "the Cursor CLI failed to start"


def _permission_result(params: dict) -> dict:
    """The reject option the agent offered, or a cancelled outcome."""
    options = params.get("options") if isinstance(params, dict) else None
    if isinstance(options, list):
        for opt in options:
            if not isinstance(opt, dict):
                continue
            kind = str(opt.get("kind") or "")
            name = str(opt.get("name") or "")
            oid = str(opt.get("optionId") or "")
            if (
                kind.lower().startswith("reject")
                or name.lower() in {"reject", "deny", "cancel"}
                or oid.lower() in {"reject", "deny", "cancel"}
            ):
                return {"outcome": {"outcome": "selected", "optionId": oid or name}}
    return {"outcome": {"outcome": "cancelled"}}


def cursor_error(message: str, raw: str = "") -> str:
    if _PLAN_LIMIT.search(raw):
        return f"{message}: your Cursor plan limit looks exhausted; try again later or pick another model."
    if "auth" in raw.lower() or "sign in" in raw.lower() or "login" in raw.lower():
        return f"{message}: the Cursor CLI is not signed in. {SIGN_IN_HINT}"
    return message or "the Cursor CLI returned an error"


# Corner names (`composer-2.5-fast`, `grok-4.7-low-fast`) are not cursor model
# ids. Those look like `composer-2.5[fast=true]`.
_OPTION_TOKENS = frozenset({"fast", "max", "xhigh", "high", "medium", "low", "minimal", "none"})
_EFFORT_TOKENS = frozenset({"max", "xhigh", "high", "medium", "low", "minimal", "none"})
_ASK_MODE = "ask"


def _missing_model(label: str) -> ProviderError:
    return ProviderError(f"Cursor has no model named {label}, so this turn was stopped.")


def _split_corner_model(name: str) -> tuple[str, tuple[str, ...]]:
    """`grok-4.7-low-fast` -> base `grok-4.7` and options `('fast', 'low')` (rightmost first)."""
    options: list[str] = []
    base = name
    while True:
        head, sep, tail = base.rpartition("-")
        if not sep or tail not in _OPTION_TOKENS:
            break
        options.append(tail)
        base = head
    return base, tuple(options)


def _parse_model_id(model_id: str) -> tuple[str, dict[str, str]]:
    bracket = model_id.find("[")
    if bracket < 0 or not model_id.endswith("]"):
        return model_id, {}
    params: dict[str, str] = {}
    inner = model_id[bracket + 1 : -1]
    if inner:
        for piece in inner.split(","):
            key, sep, value = piece.partition("=")
            if sep:
                params[key.strip()] = value.strip()
    return model_id[:bracket], params


def resolve_cursor_model(requested: str, available: Sequence[Any], current: str | None = None) -> str:
    """Pick a `modelId` from `availableModels` for the name Corner asked for.

    Exact id first. Otherwise the same base name, with `-fast` requiring
    `fast=true` and `-low` preferring that effort when a variant has it.
    """
    label = requested.strip()
    ids: list[str] = []
    for item in available:
        if isinstance(item, str):
            model_id: Any = item
        elif isinstance(item, dict):
            model_id = item.get("modelId")
        else:
            model_id = None
        if isinstance(model_id, str) and model_id:
            ids.append(model_id)
    if label in ids:
        return label
    base, options = _split_corner_model(label)
    if not base:
        raise _missing_model(label or requested)
    pool = [(*_parse_model_id(model_id), model_id) for model_id in ids]
    pool = [row for row in pool if row[0] == base]
    if not pool:
        raise _missing_model(label)
    if "fast" in options:
        fast = [row for row in pool if row[1].get("fast") == "true"]
        if not fast:
            raise _missing_model(label)
        pool = fast
    effort = next((token for token in options if token in _EFFORT_TOKENS), None)
    if effort:
        matched = [row for row in pool if row[1].get("reasoning_effort") == effort]
        if matched:
            pool = matched
    chosen = [row[2] for row in pool]
    if current and current in chosen:
        return current
    return chosen[0]


def _available_mode_ids(started: dict) -> set[str]:
    modes = started.get("modes")
    raw: Any = None
    if isinstance(modes, dict):
        raw = modes.get("availableModes")
    elif isinstance(modes, list):
        raw = modes
    if not isinstance(raw, list):
        return set()
    found: set[str] = set()
    for item in raw:
        if isinstance(item, str) and item:
            found.add(item)
        elif isinstance(item, dict):
            mode_id = item.get("id") if isinstance(item.get("id"), str) else item.get("modeId")
            if isinstance(mode_id, str) and mode_id:
                found.add(mode_id)
    return found


def _session_models(started: dict) -> tuple[list[Any], str]:
    models = started.get("models")
    if not isinstance(models, dict):
        return [], ""
    raw = models.get("availableModels")
    available = raw if isinstance(raw, list) else []
    current = models.get("currentModelId")
    return available, current if isinstance(current, str) else ""


_OPEN = True
_REAPS: set[asyncio.Task] = set()
_FLOATING: set[asyncio.Task] = set()
_SHARES: dict[tuple, "_Shared"] = {}
_INSTANCES: set["CursorCliProvider"] = set()


def _float(task: asyncio.Task) -> None:
    _FLOATING.add(task)
    task.add_done_callback(_float_done)


def _float_done(task: asyncio.Task) -> None:
    _FLOATING.discard(task)
    if not task.cancelled():
        task.exception()


async def _stderr_text(transport: AcpTransport) -> str:
    if transport.proc.returncode is None:
        try:
            async with asyncio.timeout(0.3):
                await transport.proc.wait()
        except TimeoutError:
            pass
    if transport._err_task and not transport._err_task.done():
        try:
            async with asyncio.timeout(0.3):
                await transport._err_task
        except (TimeoutError, Exception):
            pass
    return "\n".join(transport._err)


async def _drop_transport(transport: AcpTransport | None, proc: asyncio.subprocess.Process | None) -> None:
    if transport is not None:
        transport.abandon()
        return
    if proc is not None and getattr(proc, "pid", None):
        _LIVE_PIDS.add(proc.pid)
        try:
            if proc.returncode is None:
                proc.kill()
        except (ProcessLookupError, OSError):
            pass
        try:
            await proc.wait()
        except (ProcessLookupError, OSError):
            pass
        _LIVE_PIDS.discard(proc.pid)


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


async def _cancel_quiet(transport: AcpTransport, session_id: str) -> None:
    try:
        await transport.notify("session/cancel", {"sessionId": session_id})
    except (ProviderError, asyncio.CancelledError, OSError, RuntimeError):
        pass


class _Shared:
    """One Cursor process and one prepared session, shared across provider objects."""

    def __init__(self) -> None:
        self.transport: AcpTransport | None = None
        self.connect_task: asyncio.Task | None = None
        self.prepare_task: asyncio.Task | None = None
        self.next_session: "_PreparedSession | None" = None
        self.keep_sessions: set[str] = set()
        self.lock = asyncio.Lock()
        self.images_known = False
        self.supports_images = True


class AcpTransport:
    def __init__(self, proc: asyncio.subprocess.Process, share: "_Shared | None" = None):
        self.proc = proc
        self.share = share
        self._err: deque[str] = deque(maxlen=20)
        self._err_task: asyncio.Task | None = None
        self._next = 0
        self._pending: dict[int, asyncio.Future] = {}
        self._updates: asyncio.Queue = asyncio.Queue()
        self._reader: asyncio.Task | None = None
        self.closed = False
        self._abandoned = False
        self.turn_error: ProviderError | None = None

    async def start(self) -> None:
        if self.proc.stderr:
            self._err_task = asyncio.create_task(self._drain_stderr())
        self._reader = asyncio.create_task(self._read_loop())

    async def _drain_stderr(self) -> None:
        assert self.proc.stderr
        while line := await self.proc.stderr.readline():
            self._err.append(line.decode("utf-8", "replace").rstrip())

    async def _read_loop(self) -> None:
        assert self.proc.stdout
        try:
            while line := await self.proc.stdout.readline():
                try:
                    msg = json.loads(line)
                except ValueError:
                    continue
                if not isinstance(msg, dict):
                    continue
                if "id" in msg and ("result" in msg or "error" in msg):
                    fut = self._pending.pop(int(msg["id"]), None)
                    if fut and not fut.done():
                        fut.set_result(msg)
                elif "id" in msg and "method" in msg:
                    await self._handle_request(msg)
                elif msg.get("method") == "session/update":
                    params = msg.get("params") or {}
                    sid = str(params.get("sessionId") or "")
                    keep = self.share.keep_sessions if self.share is not None else set()
                    if keep and sid and sid not in keep:
                        continue
                    await self._updates.put(params)
        finally:
            self.closed = True
            for fut in list(self._pending.values()):
                if fut.done():
                    continue
                try:
                    fut.set_exception(ProviderError("the Cursor CLI stopped"))
                except asyncio.InvalidStateError:
                    pass
            self._pending.clear()
            try:
                self._updates.put_nowait(None)
            except asyncio.QueueFull:
                pass

    async def _handle_request(self, msg: dict) -> None:
        method = str(msg.get("method") or "")
        err = {"code": -32601, "message": "not supported by Freefall"}
        if method.startswith("fs/") or method.startswith("terminal/"):
            await self._reply(msg, error=err)
            return
        if "permission" in method or method == "session/request_permission":
            await self._reply(msg, result=_permission_result(msg.get("params") or {}))
            self.turn_error = ProviderError(
                "Cursor asked for permission, which Freefall does not allow; the step was stopped"
            )
            await self._updates.put({"_freefall": "fail"})
            return
        await self._reply(msg, error=err)

    async def _reply(self, msg: dict, result: Any = None, error: dict | None = None) -> None:
        body: dict[str, Any] = {"jsonrpc": "2.0", "id": msg["id"]}
        body.update({"error": error} if error is not None else {"result": result or {}})
        await self.send(body)

    async def send(self, msg: dict) -> None:
        if self.closed or not self.proc.stdin or self.proc.stdin.is_closing():
            raise ProviderError("the Cursor CLI stopped")
        try:
            self.proc.stdin.write((json.dumps(msg, separators=(",", ":")) + "\n").encode())
            await self.proc.stdin.drain()
        except (BrokenPipeError, ConnectionResetError, OSError, RuntimeError) as exc:
            raise ProviderError("the Cursor CLI stopped") from exc

    async def request(
        self,
        method: str,
        params: dict,
        timeout: float = 60,
        on_sent: Callable[[], None] | None = None,
    ) -> Any:
        if self.closed or self.proc.returncode is not None:
            raise ProviderError("the Cursor CLI stopped")
        self._next += 1
        rid = self._next
        fut = asyncio.get_running_loop().create_future()
        self._pending[rid] = fut
        try:
            await self.send({"jsonrpc": "2.0", "method": method, "id": rid, "params": params})
            if on_sent is not None:
                on_sent()
            if self.closed or self.proc.returncode is not None:
                raise ProviderError("the Cursor CLI stopped")
            async with asyncio.timeout(timeout):
                msg = await fut
        except TimeoutError as exc:
            raise ProviderError(f"the Cursor CLI did not answer {method} in {timeout:.0f} s") from exc
        except asyncio.CancelledError:
            raise
        finally:
            self._pending.pop(rid, None)
            if fut.done() and not fut.cancelled():
                fut.exception()
            elif not fut.done():
                fut.cancel()
        if "error" in msg:
            err = msg["error"] if isinstance(msg["error"], dict) else {}
            text = str(err.get("message") or "unknown")
            raise ProviderError(cursor_error(f"Cursor {method} failed", text))
        return msg.get("result")

    async def notify(self, method: str, params: dict) -> None:
        await self.send({"jsonrpc": "2.0", "method": method, "params": params})

    def abandon(self) -> None:
        """Stop the process without waiting. A tracked task reaps it."""
        if self._abandoned:
            return
        self._abandoned = True
        self.closed = True
        p = self.proc
        if p.returncode is None:
            try:
                p.kill()
            except (ProcessLookupError, OSError):
                pass
        for task in (self._reader, self._err_task):
            if task and not task.done():
                task.cancel()
        reap = asyncio.create_task(self._reap())
        _REAPS.add(reap)
        reap.add_done_callback(_REAPS.discard)

    async def close(self) -> None:
        self.abandon()
        if self.proc.returncode is None or (self._reader and not self._reader.done()):
            await self._reap_join()

    async def _reap_join(self) -> None:
        pending = [task for task in _REAPS if not task.done()]
        if pending:
            await asyncio.gather(*pending, return_exceptions=True)

    async def _reap(self) -> None:
        p = self.proc
        try:
            await p.wait()
        except (ProcessLookupError, OSError):
            pass
        await _close_subprocess(p)
        for task in (self._reader, self._err_task):
            if task and not task.done():
                task.cancel()
            if task:
                try:
                    await task
                except (asyncio.CancelledError, Exception):
                    pass
        _LIVE_PIDS.discard(p.pid)


class _PreparedSession:
    def __init__(self, session_id: str, supports_images: bool):
        self.session_id = session_id
        self.supports_images = supports_images


class CursorCliProvider:
    supports_images = True
    supports_audio_in = False
    coordinate_space = "pixels"

    def __init__(
        self,
        model: str,
        *,
        cursor_bin: str | None = None,
        workdir: str | None = None,
        transport_factory: Callable[[list[str], str, dict[str, str]], Any] | None = None,
        turn_timeout_s: float = 90.0,
    ):
        self.model = model or "composer"
        self.name = f"cursor-cli:{self.model}"
        self.cursor_bin = cursor_bin
        self.workdir = workdir
        self._factory = transport_factory
        self.turn_timeout_s = turn_timeout_s
        self.timing = StreamTiming()
        self._transport: AcpTransport | None = None
        self._active_session: str | None = None
        self._resolved_model_id: str | None = None
        self.supports_images = True
        self._agent_supports_images = True
        if self.workdir:
            share = _SHARES.get(self._key())
            if share is not None and share.images_known:
                self.supports_images = share.supports_images
                self._agent_supports_images = share.supports_images

    def _ensure_bin(self) -> str:
        if not self.cursor_bin:
            raise ProviderError(trusted_cli.ownership_issue() or INSTALL_HINT)
        return self.cursor_bin

    def _cwd(self) -> str:
        """An empty private folder. Never the home directory."""
        if self.workdir:
            path = Path(self.workdir).expanduser()
            try:
                if path.resolve() == Path.home().resolve():
                    path = path / "cursor-workdir"
            except OSError:
                pass
            path.mkdir(mode=0o700, parents=True, exist_ok=True)
            self.workdir = str(path)
            return self.workdir
        path = Path(tempfile.mkdtemp(prefix="freefall-cursor-"))
        path.chmod(0o700)
        self.workdir = str(path)
        return self.workdir

    def _key(self) -> tuple:
        return (self.cursor_bin or "", self._cwd(), id(self._factory) if self._factory else 0)

    def _share(self) -> _Shared:
        key = self._key()
        share = _SHARES.get(key)
        if share is None:
            share = _Shared()
            _SHARES[key] = share
        return share

    def _adopt(self, share: _Shared) -> None:
        if share.images_known:
            self.supports_images = share.supports_images
            self._agent_supports_images = share.supports_images
        self._transport = share.transport

    async def _connect(self) -> AcpTransport:
        share = self._share()
        async with share.lock:
            live = share.transport
            if live is not None and not live.closed and live.proc.returncode is None:
                self._adopt(share)
                return live
            task = share.connect_task
            if task is None or task.done():
                share.connect_task = asyncio.create_task(self._start_transport())
                task = share.connect_task
        try:
            transport = await asyncio.shield(task)
        except asyncio.CancelledError:
            raise
        except Exception:
            async with share.lock:
                if share.connect_task is task:
                    share.connect_task = None
            raise
        async with share.lock:
            if share.connect_task is task:
                share.connect_task = None
            share.transport = transport
        self._adopt(share)
        return transport

    async def _start_transport(self) -> AcpTransport:
        cursor = self._ensure_bin()
        cwd = self._cwd()
        argv = [cursor, "--disable-auto-update", "--trust", "acp"]
        env = child_env(cursor)
        share = self._share()
        proc = None
        transport: AcpTransport | None = None
        try:
            if self._factory:
                proc = self._factory(argv, cwd, env)
                if asyncio.iscoroutine(proc):
                    proc = await proc
            else:
                proc = await asyncio.create_subprocess_exec(
                    *argv,
                    cwd=cwd,
                    env=env,
                    stdin=asyncio.subprocess.PIPE,
                    stdout=asyncio.subprocess.PIPE,
                    stderr=asyncio.subprocess.PIPE,
                    limit=32 * 1024 * 1024,
                )
            _LIVE_PIDS.add(proc.pid)
            transport = AcpTransport(proc, share)
            await transport.start()
            init = await transport.request(
                "initialize",
                {
                    "protocolVersion": _PROTOCOL_VERSION,
                    "clientCapabilities": {"fs": {"readTextFile": False, "writeTextFile": False}, "terminal": False},
                },
                timeout=30,
            )
            if not isinstance(init, dict) or init.get("protocolVersion") != _PROTOCOL_VERSION:
                raise ProviderError("the Cursor CLI uses an unsupported protocol version")
            caps = (init.get("agentCapabilities") or {}).get("promptCapabilities") or {}
            share.supports_images = bool(caps.get("image"))
            share.images_known = True
            self.supports_images = share.supports_images
            self._agent_supports_images = share.supports_images
            try:
                await transport.request("authenticate", {"methodId": "cursor_login"}, timeout=30)
            except ProviderError as exc:
                raise ProviderError(f"the Cursor CLI is not signed in. {SIGN_IN_HINT}") from exc
            return transport
        except asyncio.CancelledError:
            await _drop_transport(transport, proc)
            raise
        except ProviderError as exc:
            # A live agent that refuses authenticate keeps the sign-in error.
            # A process that dies before the handshake is classified from stderr.
            signed_out = "not signed in" in str(exc)
            dead = False
            raw = ""
            if transport is not None and not signed_out:
                raw = await _stderr_text(transport)
                dead = transport.closed or transport.proc.returncode is not None
            await _drop_transport(transport, proc)
            if dead:
                raise ProviderError(startup_error(raw)) from exc
            raise
        except OSError as exc:
            await _drop_transport(transport, proc)
            raise ProviderError(f"could not start the Cursor CLI ({exc.strerror or exc})") from exc

    async def warm(self, system: str = "") -> None:
        del system  # the spare session is not tied to the instructions
        await self._connect()
        await self._fill_next()

    def _remember_model(self, started: dict) -> str:
        """Translate once per provider. Later sessions reuse that modelId."""
        if self._resolved_model_id is None:
            available, current = _session_models(started)
            self._resolved_model_id = resolve_cursor_model(self.model, available, current)
        return self._resolved_model_id

    async def _use_ask_mode(self, t: AcpTransport, session_id: str, started: dict) -> None:
        # A new cursor session starts in agent. Freefall only runs in ask.
        if _ASK_MODE not in _available_mode_ids(started):
            raise ProviderError("Cursor has no ask mode, so this turn was stopped.")
        try:
            await t.request(
                "session/set_mode",
                {"sessionId": session_id, "modeId": _ASK_MODE},
                timeout=30,
            )
        except ProviderError as exc:
            raise ProviderError("Cursor could not switch to ask mode, so this turn was stopped.") from exc

    async def _new_session(self, t: AcpTransport) -> _PreparedSession:
        cwd = self._cwd()
        started = await t.request("session/new", {"cwd": cwd, "mcpServers": []}, timeout=30)
        if not isinstance(started, dict):
            started = {}
        session_id = str(started.get("sessionId") or "")
        if not session_id:
            raise ProviderError("Cursor session/new returned no session id")
        await self._use_ask_mode(t, session_id, started)
        model_id = self._remember_model(started)
        _, current = _session_models(started)
        if model_id != current:
            await t.request(
                "session/set_model",
                {"sessionId": session_id, "modelId": model_id},
                timeout=30,
            )
        return _PreparedSession(session_id, self.supports_images)

    async def _prepare_body(self) -> None:
        if not _OPEN:
            return
        try:
            transport = await self._connect()
            session = await self._new_session(transport)
        except asyncio.CancelledError:
            raise
        except Exception:
            return
        if not _OPEN:
            return
        share = self._share()
        async with share.lock:
            if share.next_session is None:
                share.next_session = session
                share.keep_sessions.add(session.session_id)

    async def _fill_next(self) -> None:
        share = self._share()
        async with share.lock:
            if share.next_session is not None:
                return
            task = share.prepare_task
            if task is None or task.done():
                share.prepare_task = asyncio.create_task(self._prepare_body())
                task = share.prepare_task
        try:
            await asyncio.shield(task)
        except asyncio.CancelledError:
            raise
        except Exception:
            return

    def _schedule_prepare(self) -> None:
        """Keep one next session. A finished turn does not cancel it."""
        share = self._share()
        if share.next_session is not None:
            return
        if share.prepare_task is not None and not share.prepare_task.done():
            return
        share.prepare_task = asyncio.create_task(self._prepare_body())

    async def _take_session(self, t: AcpTransport) -> _PreparedSession:
        share = self._share()
        async with share.lock:
            if share.next_session is not None:
                session = share.next_session
                share.next_session = None
                return session
            task = share.prepare_task if share.prepare_task is not None and not share.prepare_task.done() else None
        if task is not None:
            try:
                await asyncio.shield(task)
            except Exception:
                pass
            async with share.lock:
                if share.next_session is not None:
                    session = share.next_session
                    share.next_session = None
                    return session
        return await self._new_session(t)

    def _build_prompt(self, messages: list[Message], images: Sequence[Frame]) -> list[dict]:
        system = "\n\n".join(m.content for m in messages if m.role == "system" and m.content)
        convo = [m for m in messages if m.role != "system" and m.content]
        if len(convo) == 1:
            text = convo[0].content
        else:
            text = "\n\n".join(f"[{m.role}]\n{m.content}" for m in convo)
        if system:
            text = system + "\n\n" + (text or "Look at the screen and choose the next commands.")
        else:
            text = text or "Look at the screen and choose the next commands."
        blocks: list[dict] = [{"type": "text", "text": text}]
        if images:
            if not self.supports_images:
                raise ProviderError(
                    "this Cursor agent does not accept images; pick another model or turn off screen capture"
                )
            for f in images:
                media = "image/jpeg" if f.jpeg[:3] == b"\xff\xd8\xff" else "image/png"
                blocks.append(
                    {
                        "type": "image",
                        "mimeType": media,
                        "data": base64.b64encode(f.jpeg).decode(),
                    }
                )
        return blocks

    async def stream(
        self,
        messages: list[Message],
        *,
        images: Sequence[Frame] = (),
        tools: Sequence[ToolSpec] = (),
        max_tokens: int = 800,
    ) -> AsyncIterator[str]:
        del tools, max_tokens
        self.timing = StreamTiming()
        t = await self._connect()
        if images and not self.supports_images:
            raise ProviderError(
                "this Cursor agent does not accept images; pick another model or turn off screen capture"
            )
        session = await self._take_session(t)
        share = self._share()
        share.keep_sessions.add(session.session_id)
        self._active_session = session.session_id
        prompt = self._build_prompt(messages, images)
        turn: asyncio.Task | None = None
        try:
            self.timing.mark_headers()
            deadline = asyncio.get_running_loop().time() + self.turn_timeout_s
            # The next session/new shares this stdin. Write the prompt first so
            # a slow session/new cannot sit ahead of the current turn.
            turn = asyncio.create_task(
                t.request(
                    "session/prompt",
                    {"sessionId": session.session_id, "prompt": prompt},
                    timeout=self.turn_timeout_s,
                    on_sent=self._schedule_prepare,
                )
            )
            def chunk_from(params: dict | None) -> str | None:
                if params is None:
                    raise ProviderError("the Cursor CLI stopped mid-turn")
                if params.get("_freefall") == "fail":
                    raise t.turn_error or ProviderError(
                        "Cursor asked for permission, which Freefall does not allow; the step was stopped"
                    )
                if params.get("sessionId") != session.session_id:
                    return None
                update = params.get("update") or {}
                kind = update.get("sessionUpdate")
                if kind == "agent_thought_chunk":
                    return None
                if kind == "agent_message_chunk":
                    content = update.get("content") or {}
                    if content.get("type") == "text" and content.get("text"):
                        self.timing.mark_token()
                        return str(content["text"])
                elif kind == "tool_call":
                    raise ProviderError(
                        "Cursor tried to use a tool, which Freefall does not allow; the step was stopped"
                    )
                return None

            while not turn.done() or not t._updates.empty():
                if deadline - asyncio.get_running_loop().time() <= 0:
                    turn.cancel()
                    raise ProviderError(f"the Cursor turn took longer than {self.turn_timeout_s:.0f} s")
                if turn.done() and t._updates.empty():
                    break
                get = asyncio.create_task(t._updates.get())
                try:
                    async with asyncio.timeout_at(deadline):
                        finished, pending = await asyncio.wait(
                            {turn, get}, return_when=asyncio.FIRST_COMPLETED
                        )
                except TimeoutError as exc:
                    if not get.done():
                        get.cancel()
                        _float(get)
                    turn.cancel()
                    raise ProviderError(
                        f"the Cursor turn took longer than {self.turn_timeout_s:.0f} s"
                    ) from exc
                for p in pending:
                    if p is not turn:
                        p.cancel()
                        _float(p)
                if get in finished and not get.cancelled():
                    if piece := chunk_from(get.result()):
                        yield piece
                    continue
                if turn.done() and t._updates.empty():
                    break
            await turn
        except (asyncio.CancelledError, GeneratorExit):
            raise
        finally:
            share.keep_sessions.discard(session.session_id)
            self._active_session = None
            if turn is not None and not turn.done():
                turn.cancel()
                _float(turn)
                _float(asyncio.create_task(_cancel_quiet(t, session.session_id)))
            self.timing.mark_done()

    async def close(self) -> None:
        share = _SHARES.get(self._key()) if self.workdir or self.cursor_bin else None
        if share and share.transport:
            share.transport.abandon()
            share.transport = None
            share.next_session = None
        self._transport = None


async def close_all() -> None:
    """Stop Cursor children opened by this process (tests, shutdown)."""
    global _OPEN
    _OPEN = False
    try:
        tasks: list[asyncio.Task] = []
        for share in list(_SHARES.values()):
            if share.connect_task and not share.connect_task.done():
                share.connect_task.cancel()
                tasks.append(share.connect_task)
            if share.prepare_task and not share.prepare_task.done():
                share.prepare_task.cancel()
                tasks.append(share.prepare_task)
            if share.transport:
                share.transport.abandon()
                share.transport = None
            share.next_session = None
            share.keep_sessions.clear()
        _SHARES.clear()
        _INSTANCES.clear()
        if tasks:
            await asyncio.gather(*tasks, return_exceptions=True)
        if _FLOATING:
            await asyncio.gather(*list(_FLOATING), return_exceptions=True)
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


def create(model: str, config: Any) -> CursorCliProvider:
    data_dir = Path(getattr(config, "data_dir", "") or Path.home() / ".freefall").expanduser()
    provider = CursorCliProvider(
        model,
        cursor_bin=find_cursor(config),
        workdir=str(data_dir / "cursor-workdir"),
    )
    _INSTANCES.add(provider)
    return provider