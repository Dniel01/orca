import type { StringDecoder } from 'node:string_decoder'
import type { FreefallStreamChunk } from './service-types'

const STDOUT_CAP = 1024 * 1024

export function decodeFreefallChunk(decoder: StringDecoder, chunk: FreefallStreamChunk): string {
  if (typeof chunk === 'string') {
    return chunk
  }
  return decoder.write(Buffer.from(chunk))
}

export function appendFreefallStdout(
  state: { buffer: string },
  text: string,
  onLine: (line: string) => void
): void {
  state.buffer += text
  if (state.buffer.length > STDOUT_CAP) {
    state.buffer = state.buffer.slice(-STDOUT_CAP)
  }
  for (;;) {
    const newline = state.buffer.indexOf('\n')
    if (newline === -1) {
      break
    }
    const line = state.buffer.slice(0, newline)
    state.buffer = state.buffer.slice(newline + 1)
    onLine(line)
  }
}
