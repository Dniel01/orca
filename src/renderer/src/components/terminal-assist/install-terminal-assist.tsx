/* eslint-disable max-lines -- Why: one installer wires every assist key; splitting it would hide the order they run in. */
import { createRoot } from 'react-dom/client'
import type { Terminal } from '@xterm/xterm'
import {
  completionTail,
  rankLocalSuggestions
} from '../../../../shared/terminal-assist/terminal-assist-rank'
import type {
  TerminalAssistContext,
  TerminalAssistSuggestion
} from '../../../../shared/terminal-assist/terminal-assist-types'
import { TerminalAssistPopup, type TerminalAssistView } from './TerminalAssistPopup'
import {
  captureLineAnchor,
  cursorOffsetInLine,
  cursorRow,
  readRecentOutput,
  readTypedLine,
  type LineAnchor
} from './terminal-assist-line'
import { terminalCellSize } from './terminal-cell-size'

export type TerminalAssistPaneInput = {
  terminal: Terminal
  container: HTMLElement
  /** Live shell folder, as the pane knows it; empty when unknown. */
  getCwd: () => Promise<string>
}

const LOCAL_DELAY_MS = 25
const AI_DELAY_MS = 900
const MIN_AI_INPUT = 3
const MAX_SHOWN = 6

const HIDDEN: TerminalAssistView = {
  visible: false,
  mode: 'complete',
  left: 0,
  top: 0,
  placeAbove: false,
  maxWidth: 620,
  suggestions: [],
  selected: 0,
  aiState: 'idle',
  aiLabel: '',
  askText: ''
}

function newRequestId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

/**
 * NeXus: Warp-style help on a shell pane. While you type, a list of likely commands opens under the
 * line (history, project scripts, git, then the AI). `#` at the start asks the AI in plain words.
 * It only ever types into the line; running a command is always your own Enter.
 */
export function installTerminalAssist(input: TerminalAssistPaneInput): () => void {
  const api = window.api.terminalAssist
  if (!api) {
    return () => {}
  }
  const { terminal, container } = input
  const host = document.createElement('div')
  host.dataset.terminalAssistHost = ''
  host.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:30;overflow:visible'
  // The pane is the positioning box for the popup.
  if (getComputedStyle(container).position === 'static') {
    container.style.position = 'relative'
  }
  container.appendChild(host)
  const root = createRoot(host)

  let view: TerminalAssistView = HIDDEN
  let anchor: LineAnchor | null = null
  let typed = ''
  let dismissedFor: string | null = null
  let selectionMoved = false
  let context: TerminalAssistContext | null = null
  let contextCwd = ''
  let aiForInput = ''
  let aiSuggestions: TerminalAssistSuggestion[] = []
  let aiRequestId: string | null = null
  let aiTimer: number | null = null
  let localTimer: number | null = null
  let insertingDepth = 0
  const recentCommands: string[] = []
  let disposed = false

  const render = (): void => {
    if (!disposed) {
      root.render(<TerminalAssistPopup view={view} onPick={(index) => accept(index)} />)
    }
  }

  const setView = (next: TerminalAssistView): void => {
    view = next
    render()
  }

  const hide = (): void => {
    if (view.visible) {
      setView({ ...HIDDEN })
    }
  }

  const cancelAi = (): void => {
    if (aiTimer !== null) {
      window.clearTimeout(aiTimer)
      aiTimer = null
    }
    if (aiRequestId) {
      void api.cancel(aiRequestId)
      aiRequestId = null
    }
  }

  const resetLine = (): void => {
    anchor = null
    typed = ''
    dismissedFor = null
    selectionMoved = false
    aiForInput = ''
    aiSuggestions = []
    cancelAi()
    hide()
  }

  const refreshContext = async (): Promise<void> => {
    const cwd = await input.getCwd().catch(() => '')
    if (disposed) {
      return
    }
    if (context && cwd === contextCwd) {
      return
    }
    contextCwd = cwd
    try {
      context = await api.getContext(cwd)
      if (!disposed && anchor) {
        update()
      }
    } catch {
      // No context: suggestions fall back to git basics.
    }
  }

  const placement = (): Pick<TerminalAssistView, 'left' | 'top' | 'placeAbove' | 'maxWidth'> => {
    const cell = terminalCellSize(terminal, container)
    const screen = container.querySelector('.xterm-screen')?.getBoundingClientRect()
    const paneRect = container.getBoundingClientRect()
    const offsetLeft = screen ? screen.left - paneRect.left : 0
    const offsetTop = screen ? screen.top - paneRect.top : 0
    const buffer = terminal.buffer.active
    const rowOnScreen = cursorRow(terminal) - buffer.viewportY
    const left = Math.max(4, offsetLeft + (anchor?.x ?? 0) * cell.width - 14)
    const lineBottom = offsetTop + (rowOnScreen + 1) * cell.height
    const spaceBelow = paneRect.height - lineBottom
    const placeAbove = spaceBelow < 220 && lineBottom > paneRect.height / 2
    return {
      left: Math.min(left, Math.max(4, paneRect.width - 320)),
      top: placeAbove
        ? paneRect.height - (offsetTop + rowOnScreen * cell.height) + 6
        : lineBottom + 6,
      placeAbove,
      maxWidth: Math.max(280, paneRect.width - left - 12)
    }
  }

  const askText = (): string => typed.replace(/^\s*#\s*/, '')

  const update = (): void => {
    if (!anchor || terminal.buffer.active.type === 'alternate') {
      hide()
      return
    }
    typed = readTypedLine(terminal, anchor)
    if (!typed.trim() || typed === dismissedFor) {
      hide()
      return
    }
    if (typed.trimStart().startsWith('#')) {
      const text = askText()
      if (!text) {
        hide()
        return
      }
      const answeredThis = aiForInput === typed
      setView({
        ...view,
        ...placement(),
        visible: true,
        mode: 'ask',
        suggestions: answeredThis ? aiSuggestions : [],
        selected: 0,
        aiState: aiRequestId ? 'thinking' : view.mode === 'ask' ? view.aiState : 'idle',
        askText: text
      })
      return
    }
    const local = rankLocalSuggestions(typed, context, MAX_SHOWN)
    const ai = aiForInput && typed.startsWith(aiForInput.trimEnd()) ? aiSuggestions : []
    const merged: TerminalAssistSuggestion[] = []
    for (const suggestion of [
      ...ai.filter((item) => item.command.startsWith(typed)),
      ...local,
      ...ai
    ]) {
      if (
        suggestion.command !== typed &&
        !merged.some((item) => item.command === suggestion.command)
      ) {
        merged.push(suggestion)
      }
    }
    const suggestions = merged.slice(0, MAX_SHOWN)
    if (!suggestions.length && !aiRequestId) {
      hide()
    } else {
      setView({
        ...view,
        ...placement(),
        visible: suggestions.length > 0,
        mode: 'complete',
        suggestions,
        selected: selectionMoved ? Math.min(view.selected, suggestions.length - 1) : 0,
        aiState: aiRequestId ? 'thinking' : 'idle',
        askText: ''
      })
    }
    scheduleAi()
  }

  const runAi = async (mode: 'complete' | 'ask'): Promise<void> => {
    if (!anchor) {
      return
    }
    cancelAi()
    const requestId = newRequestId()
    const forInput = typed
    aiRequestId = requestId
    if (mode === 'ask') {
      setView({
        ...view,
        ...placement(),
        visible: true,
        mode: 'ask',
        aiState: 'thinking',
        askText: askText()
      })
    }
    const result = await api
      .suggest({
        requestId,
        mode,
        input: mode === 'ask' ? askText() : forInput,
        cwd: contextCwd,
        recentCommands: [...(context?.history.slice(-10) ?? []), ...recentCommands].slice(-15),
        recentOutput: readRecentOutput(terminal, anchor),
        git: context?.git ?? null,
        projectCommands: context?.projectCommands.map((item) => item.command) ?? []
      })
      .catch(() => ({ status: 'failed' as const, reason: 'ipc' }))
    if (disposed || aiRequestId !== requestId) {
      return
    }
    aiRequestId = null
    if (result.status === 'ok') {
      aiForInput = forInput
      aiSuggestions = result.suggestions
      view = { ...view, aiLabel: result.agentLabel, aiState: 'idle' }
    } else {
      view = { ...view, aiState: result.status === 'canceled' ? 'idle' : 'failed' }
    }
    if (typed === forInput) {
      update()
    }
  }

  const scheduleAi = (): void => {
    if (aiTimer !== null) {
      window.clearTimeout(aiTimer)
    }
    aiTimer = null
    if (
      typed.trim().length < MIN_AI_INPUT ||
      aiForInput === typed ||
      typed.trimStart().startsWith('#')
    ) {
      return
    }
    aiTimer = window.setTimeout(() => {
      aiTimer = null
      void runAi('complete')
    }, AI_DELAY_MS)
  }

  const typeIntoLine = (text: string): void => {
    insertingDepth++
    try {
      // terminal.input marks the bytes as the user's own, so they reach the shell like typed keys.
      terminal.input(text)
    } finally {
      insertingDepth--
    }
  }

  /** Puts the command on the line; it never presses Enter. */
  const placeCommand = (command: string): void => {
    const tail = completionTail(typed, command)
    const atEnd = anchor ? cursorOffsetInLine(terminal, anchor) >= typed.length : true
    if (tail !== null && atEnd) {
      typeIntoLine(tail)
    } else {
      // Ctrl-E to the end, Ctrl-U to clear the line, then the new command.
      typeIntoLine(`\x05\x15${command}`)
    }
    dismissedFor = command
    selectionMoved = false
    hide()
  }

  function accept(index: number): void {
    if (view.mode === 'ask') {
      if (view.suggestions.length) {
        placeCommand(view.suggestions.map((step) => step.command).join(' && '))
      }
      return
    }
    const suggestion = view.suggestions[index]
    if (suggestion) {
      placeCommand(suggestion.command)
    }
  }

  const scheduleUpdate = (): void => {
    if (localTimer !== null) {
      window.clearTimeout(localTimer)
    }
    // Wait for the shell's echo so the screen shows what was typed.
    localTimer = window.setTimeout(() => {
      localTimer = null
      update()
    }, LOCAL_DELAY_MS)
  }

  const dataDisposable = terminal.onData((data) => {
    if (insertingDepth > 0) {
      scheduleUpdate()
      return
    }
    // Replies to the program's own queries (cursor reports and the like) are not typing.
    // oxlint-disable-next-line no-control-regex -- Why: terminal replies start with the ESC byte.
    if (/^\x1b\[[\d;?]*[Rcn]$/.test(data)) {
      return
    }
    if (data === '\r' || data === '\n') {
      if (typed.trim()) {
        recentCommands.push(typed.trim())
        if (recentCommands.length > 30) {
          recentCommands.shift()
        }
      }
      resetLine()
      return
    }
    if (data === '\x03' || data === '\x04') {
      resetLine()
      return
    }
    if (terminal.buffer.active.type === 'alternate') {
      // A full-screen program (an editor, an agent) owns the keys.
      anchor = null
      hide()
      return
    }
    if (!anchor) {
      anchor = captureLineAnchor(terminal)
      void refreshContext()
    }
    scheduleUpdate()
  })

  const bufferDisposable = terminal.buffer.onBufferChange(() => {
    if (terminal.buffer.active.type === 'alternate') {
      resetLine()
    }
  })
  // Clearing the screen or scrolling moves the anchor out from under the text.
  const resizeDisposable = terminal.onResize(() => resetLine())

  const onKeyDown = (event: KeyboardEvent): void => {
    if (!view.visible || event.isComposing || event.metaKey || event.ctrlKey || event.altKey) {
      return
    }
    const take = (): void => {
      event.preventDefault()
      event.stopPropagation()
      event.stopImmediatePropagation()
    }
    if (event.key === 'Escape') {
      take()
      dismissedFor = typed
      cancelAi()
      hide()
      return
    }
    if (view.mode === 'ask') {
      if (event.key === 'Enter') {
        take()
        if (view.suggestions.length) {
          accept(0)
        } else if (!aiRequestId) {
          void runAi('ask')
        }
      }
      return
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      take()
      const count = view.suggestions.length
      const step = event.key === 'ArrowDown' ? 1 : -1
      selectionMoved = true
      setView({ ...view, selected: (view.selected + step + count) % count })
      return
    }
    if (
      event.key === 'ArrowRight' &&
      anchor &&
      cursorOffsetInLine(terminal, anchor) >= typed.length
    ) {
      take()
      accept(view.selected)
      return
    }
    if (event.key === 'Enter' && selectionMoved) {
      // After choosing with the arrows, Enter puts the choice on the line; a second Enter runs it.
      take()
      accept(view.selected)
    }
  }
  container.addEventListener('keydown', onKeyDown, true)

  const onBlur = (event: FocusEvent): void => {
    const next = event.relatedTarget
    if (!(next instanceof Node) || !container.contains(next)) {
      hide()
    }
  }
  container.addEventListener('focusout', onBlur)

  return () => {
    disposed = true
    cancelAi()
    if (localTimer !== null) {
      window.clearTimeout(localTimer)
    }
    dataDisposable.dispose()
    bufferDisposable.dispose()
    resizeDisposable.dispose()
    container.removeEventListener('keydown', onKeyDown, true)
    container.removeEventListener('focusout', onBlur)
    // Unmount after the current render pass; React warns on a synchronous unmount mid-render.
    queueMicrotask(() => {
      root.unmount()
      host.remove()
    })
  }
}
