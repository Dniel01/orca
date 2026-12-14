import type { Terminal } from '@xterm/xterm'

/** Where the typed command starts: the cursor spot just before the first key of a new line. */
export type LineAnchor = { x: number; row: number }

export function captureLineAnchor(terminal: Terminal): LineAnchor {
  const buffer = terminal.buffer.active
  return { x: buffer.cursorX, row: buffer.baseY + buffer.cursorY }
}

export function cursorRow(terminal: Terminal): number {
  const buffer = terminal.buffer.active
  return buffer.baseY + buffer.cursorY
}

/**
 * The command as the shell shows it now, from the anchor to the end of the line it wraps onto.
 * Reading the screen instead of counting keys keeps it right through arrows, history recall and edits.
 */
export function readTypedLine(terminal: Terminal, anchor: LineAnchor): string {
  const buffer = terminal.buffer.active
  const lastRow = Math.max(anchor.row, cursorRow(terminal))
  let text = ''
  for (let row = anchor.row; row <= lastRow + 4; row++) {
    const line = buffer.getLine(row)
    if (!line) {
      break
    }
    if (row > anchor.row && !line.isWrapped && row > lastRow) {
      break
    }
    const content = line.translateToString(false)
    text += row === anchor.row ? content.slice(anchor.x) : content
  }
  return text.replace(/\s+$/, '')
}

/** How far the cursor sits inside the typed text, so "accept" only appends when it is at the end. */
export function cursorOffsetInLine(terminal: Terminal, anchor: LineAnchor): number {
  const buffer = terminal.buffer.active
  const rowsDown = cursorRow(terminal) - anchor.row
  return rowsDown * terminal.cols + buffer.cursorX - anchor.x
}

/** The last lines above the command, for the AI to see what just happened. */
export function readRecentOutput(terminal: Terminal, anchor: LineAnchor, maxRows = 40): string {
  const buffer = terminal.buffer.active
  const lines: string[] = []
  for (let row = Math.max(0, anchor.row - maxRows); row < anchor.row; row++) {
    const line = buffer.getLine(row)
    if (line) {
      lines.push(line.translateToString(true))
    }
  }
  return lines.join('\n').trim()
}
