import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

const MAX_STDERR_CHARS = 256 * 1024

export function createFreefallStderrLog(filePath: string): (text: string) => void {
  let tail = ''
  return (text: string) => {
    if (!text) {
      return
    }
    tail = (tail + text).slice(-MAX_STDERR_CHARS)
    try {
      mkdirSync(dirname(filePath), { recursive: true })
      writeFileSync(filePath, tail)
    } catch {
      // A full disk must not take the settings pane down with it.
    }
  }
}
