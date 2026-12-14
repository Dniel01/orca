import { randomUUID } from 'node:crypto'
import { mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  buildTerminalAssistPrompt,
  parseTerminalAssistAnswer
} from '../../shared/terminal-assist/terminal-assist-prompt'
import type {
  TerminalAssistAiRequest,
  TerminalAssistAiResult
} from '../../shared/terminal-assist/terminal-assist-types'
import {
  prepareLocalCommitMessageAgentEnv,
  type CommitMessageAgentEnvironmentResolvers
} from '../text-generation/execution/commit-message-agent-environment'
import { resolveCommitMessageSettings as resolveTextGenerationParams } from '../text-generation/commit-message-text-generation'
import { runGenerationRequest } from '../text-generation/agent-generation-request'
import { spawnSourceControlAgent } from '../text-generation/execution/source-control-agent-launch'
import { cancelLocalGeneration } from '../text-generation/execution/source-control-generation-lanes'

export const TERMINAL_ASSIST_TIMEOUT_MS = 20_000

export type TerminalAssistDeps = {
  getSettings: () => Parameters<typeof resolveTextGenerationParams>[0]
  getAgentEnvResolvers: () => CommitMessageAgentEnvironmentResolvers | undefined
}

const stopsByRequest = new Map<string, () => void>()

export function cancelTerminalAssist(requestId: string): void {
  stopsByRequest.get(requestId)?.()
}

// Its own empty folder: the agent reads no project files, it only gets what the prompt says.
const assistFolder = (): string => join(tmpdir(), 'nexus-terminal-assist')

/**
 * Asks the AI the user already set up in NeXus (Claude by default, with its fast model) for commands.
 * Same path as dictation cleanup: no tools, an empty folder, stopped on timeout or when typing moves on.
 */
export async function suggestTerminalCommands(
  request: TerminalAssistAiRequest,
  deps: TerminalAssistDeps
): Promise<TerminalAssistAiResult> {
  const stop = Promise.withResolvers<'timed-out' | 'canceled'>()
  const timer = setTimeout(() => stop.resolve('timed-out'), TERMINAL_ASSIST_TIMEOUT_MS)
  stopsByRequest.set(request.requestId, () => stop.resolve('canceled'))
  const cwd = assistFolder()
  const laneId = randomUUID()
  let stopped = false
  try {
    // The dictation-cleanup slot already picks each agent's fastest model (Claude: haiku).
    const resolved = resolveTextGenerationParams(deps.getSettings(), undefined, 'dictationCleanup')
    if (!resolved.ok) {
      return { status: 'failed', reason: resolved.error }
    }
    const { params } = resolved
    const prepared = await Promise.race([
      prepareLocalCommitMessageAgentEnv(params.agentId, deps.getAgentEnvResolvers()),
      stop.promise
    ])
    if (typeof prepared === 'string') {
      stopped = true
      return { status: prepared }
    }
    if (!prepared.ok) {
      return { status: 'failed', reason: prepared.error }
    }
    await mkdir(cwd, { recursive: true })
    const generation = runGenerationRequest({
      params,
      prompt: buildTerminalAssistPrompt(request, process.platform),
      target: { kind: 'local', cwd, laneId, ...(prepared.env ? { env: prepared.env } : {}) },
      // Runs tool-free, like dictation cleanup.
      operation: 'dictation-cleanup',
      spawnAgent: spawnSourceControlAgent
    })
    const outcome = await Promise.race([generation, stop.promise])
    if (typeof outcome === 'string') {
      stopped = true
      return { status: outcome }
    }
    if (!outcome.success) {
      return outcome.canceled ? { status: 'canceled' } : { status: 'failed', reason: outcome.error }
    }
    return {
      status: 'ok',
      suggestions: parseTerminalAssistAnswer(outcome.rawOutput),
      agentLabel: outcome.agentLabel ?? params.agentId
    }
  } catch (error) {
    return { status: 'failed', reason: error instanceof Error ? error.message : String(error) }
  } finally {
    clearTimeout(timer)
    stopsByRequest.delete(request.requestId)
    if (stopped) {
      cancelLocalGeneration('dictation-cleanup', cwd, laneId)
    }
  }
}
