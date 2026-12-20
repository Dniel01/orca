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
    usage: 'orca ghost ask --text <order> --caller claude|grok [--detach] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'text', 'caller', 'detach'],
    booleanFlags: ['detach'],
    valueFlags: ['text', 'caller'],
    notes: [
      'Waits up to 120 seconds. Deleting, sending, paying, buying or publishing waits for Dani on this Mac.',
      '--caller is claude or grok. The caller cannot confirm the order.',
      '--detach returns at once with an id. Ask `ghost order` how it is going.'
    ],
    examples: [
      'orca ghost ask --text "abre Notas" --caller claude --json',
      'orca ghost ask --text "abre Notas" --caller claude --detach --json'
    ]
  },
  {
    path: ['ghost', 'order'],
    summary: 'Say how the latest Ghost order is going, or the one with this id',
    usage: 'orca ghost order [--id <id>] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'id'],
    valueFlags: ['id'],
    examples: ['orca ghost order --json', 'orca ghost order --id ord_abcd --json']
  },
  {
    path: ['ghost', 'stop'],
    summary: 'Stop the Ghost order that is in progress',
    usage: 'orca ghost stop [--id <id>] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'id'],
    valueFlags: ['id'],
    examples: ['orca ghost stop --json']
  },
  {
    path: ['ghost', 'claude-revoke'],
    summary: 'Cut Claude’s access so the next use asks for a new code on this Mac',
    usage: 'orca ghost claude-revoke [--json]',
    allowedFlags: [...GLOBAL_FLAGS],
    examples: ['orca ghost claude-revoke']
  }
]
