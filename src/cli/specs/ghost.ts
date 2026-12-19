import type { CommandSpec } from '../discovery/command-spec'
import { CLI_GLOBAL_FLAGS as GLOBAL_FLAGS } from '../../shared/cli/cli-argument-boundary'

export const GHOST_COMMAND_SPECS: CommandSpec[] = [
  {
    path: ['ghost', 'status'],
    summary: 'Say whether Ghost is on, which mode it is in, and which permissions are missing',
    usage: 'orca ghost status [--json]',
    allowedFlags: [...GLOBAL_FLAGS],
    examples: ['orca ghost status --json']
  },
  {
    path: ['ghost', 'ask'],
    summary: 'Give Ghost an order from Claude or Grok and wait until it finishes or needs Dani',
    usage: 'orca ghost ask --text <order> --caller claude|grok [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'text', 'caller'],
    valueFlags: ['text', 'caller'],
    notes: [
      'Waits up to 120 seconds. Deleting, sending, paying, buying or publishing waits for Dani on this Mac.',
      '--caller is claude or grok. The caller cannot confirm the order.'
    ],
    examples: ['orca ghost ask --text "abre Notas" --caller claude --json']
  }
]
