import type { CommandSpec } from '../discovery/command-spec'
import { LOCAL_COMMAND_FLAGS } from '../arguments/args'

const GUIDE_NOTE =
  'Guide mode only points: it never clicks, types or changes anything. The owner presses the control.'

export const GUIDE_COMMAND_SPECS: CommandSpec[] = [
  {
    path: ['guide', 'show'],
    summary: "Point the owner at one visible control of Corner's interface",
    usage:
      'orca guide show --target <id|label|text> [--title <text>] [--text <text>] [--step <n> --of <m>] [--json]',
    allowedFlags: [...LOCAL_COMMAND_FLAGS, 'target', 'title', 'text', 'step', 'of'],
    positionalArgs: ['target'],
    examples: [
      'orca guide show --target right-panel-browser --title "El navegador" --text "Pulsa aquí para abrirlo"',
      'orca guide show --target "Ajustes" --step 2 --of 3 --json'
    ],
    notes: [GUIDE_NOTE]
  },
  {
    path: ['guide', 'steps'],
    summary: 'Walk the owner through several controls, one step at a time',
    usage: 'orca guide steps --steps <json> [--json]   (or pipe the JSON on stdin)',
    allowedFlags: [...LOCAL_COMMAND_FLAGS, 'steps'],
    examples: [
      'orca guide steps --steps \'[{"target":"right-panel-browser","title":"Abre el navegador"},{"target":"Nueva pestaña","text":"Y aquí abres una página"}]\''
    ],
    notes: [
      'Each step is {"target","title?","text?"}. Only the first must be visible now; later ones are pointed at when they appear.',
      GUIDE_NOTE
    ]
  },
  {
    path: ['guide', 'list'],
    summary: 'List the controls of Corner that can be pointed at right now',
    usage: 'orca guide list [--filter <text>] [--limit <n>] [--json]',
    allowedFlags: [...LOCAL_COMMAND_FLAGS, 'filter', 'limit']
  },
  {
    path: ['guide', 'clear'],
    summary: 'Close the guide if one is showing',
    usage: 'orca guide clear [--json]',
    allowedFlags: [...LOCAL_COMMAND_FLAGS]
  }
]
