import { nameOutsideCaller } from './outside-caller.mts'
import { collectReplies } from './reply-mailbox.mts'

// For the HTTP bridge: which replies its client has not read, without marking them read.
nameOutsideCaller(undefined)
const replies = await collectReplies(0, true)
process.stdout.write(`${JSON.stringify(replies.map(({ id, from }) => ({ id, from })))}\n`)
