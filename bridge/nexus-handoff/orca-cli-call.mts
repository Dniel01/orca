import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import os from 'node:os'
import { promisify } from 'node:util'
import { cliResultOf } from './tool-response.mts'

const execFileAsync = promisify(execFile)

// Corner is the app's name; NeXus-Orca is the same app before the rename.
const INSTALLED_CLIS = ['Corner', 'NeXus-Orca'].map(
  (name) => `/Applications/${name}.app/Contents/Resources/bin/orca`
)

export const ORCA_CLI =
  process.env.ORCA_CLI_COMMAND ||
  (INSTALLED_CLIS.find((cli) => existsSync(cli)) ?? INSTALLED_CLIS[0])

export function orcaAppBundlePath(cliPath = ORCA_CLI): string {
  const marker = '.app/Contents/Resources/bin/orca'
  const index = cliPath.indexOf(marker)
  if (index === -1) {
    throw new Error(`Cannot infer .app bundle from Orca CLI path: ${cliPath}`)
  }
  return cliPath.slice(0, index + 4)
}

export async function orcaCli(args: string[], json = true, timeoutMs = 120_000): Promise<unknown> {
  const argv = json ? [...args, '--json'] : args
  try {
    const { stdout } = await execFileAsync(ORCA_CLI, argv, {
      // Outside any workspace, so Orca never infers this checkout as parent or target.
      cwd: os.homedir(),
      timeout: timeoutMs,
      maxBuffer: 8 * 1024 * 1024,
      env: process.env
    })
    return JSON.parse(stdout)
  } catch (error) {
    const stderr =
      error && typeof error === 'object' && 'stderr' in error ? String(error.stderr) : ''
    const stdout =
      error && typeof error === 'object' && 'stdout' in error ? String(error.stdout) : ''
    let message = [stderr.trim(), stdout.trim()].filter(Boolean).join('\n')
    if (!message && stdout.trim()) {
      try {
        const parsed = JSON.parse(stdout) as { error?: { message?: string } }
        message = parsed.error?.message ?? stdout.trim()
      } catch {
        message = stdout.trim()
      }
    }
    if (!message) {
      message = String(error)
    }
    throw new Error(message.slice(0, 4000))
  }
}

export async function orcaCliResult(
  args: string[],
  json = true,
  timeoutMs = 120_000
): Promise<unknown> {
  return cliResultOf(await orcaCli(args, json, timeoutMs))
}
