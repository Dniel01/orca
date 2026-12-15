import type { Terminal } from '@xterm/xterm'

export function terminalCellSize(
  terminal: Terminal,
  container: HTMLElement
): { width: number; height: number } {
  const screen = container.querySelector('.xterm-screen')
  const rect = screen?.getBoundingClientRect()
  if (!rect || !terminal.cols || !terminal.rows) {
    return { width: 8, height: 17 }
  }
  return { width: rect.width / terminal.cols, height: rect.height / terminal.rows }
}
