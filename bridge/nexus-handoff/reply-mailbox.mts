import { orcaCliResult } from './orca-cli-call.mts'
import { outsideMailbox } from './outside-caller.mts'
import { listJobs, saveJob, type SentJob } from './sent-jobs.mts'

type Mail = {
  id: string
  thread_id?: string | null
  subject?: string
  body?: string
  created_at?: string
}
type AgentRow = {
  orcaSessionId: string
  state?: string
  lastAssistantMessage?: string
  updatedAt?: number
}

export type Reply = {
  id: string
  from: string
  subject?: string
  text: string
  at?: string
  /** The job it answers, as message_bot or start_work returned it. */
  job?: string
}

/** The agent has stopped: it finished, or it waits on someone. */
const STOPPED: Partial<Record<string, string>> = {
  done: 'finished its turn',
  blocked: 'is stopped waiting for an approval in Corner',
  waiting: 'is stopped waiting for an answer in Corner'
}
const AGENT_POLL_MS = 8_000
/** A thread just launched still shows its old or empty state. */
const LAUNCH_GRACE_MS = 5_000

async function readMail(mailbox: string, args: string[]): Promise<Mail[]> {
  const result = (await orcaCliResult([
    'orchestration',
    'check',
    '--terminal',
    mailbox,
    '--full',
    ...args
  ])) as { messages?: Mail[] }
  return result.messages ?? []
}

function toReply(mail: Mail, jobs: readonly SentJob[]): Reply {
  const bots = jobs.filter((entry) => entry.kind === 'bot')
  // Corner's own notices start their own thread and name the job in their text.
  const job =
    bots.find((entry) => entry.id === mail.thread_id) ??
    bots.find((entry) => mail.body?.includes(entry.id))
  return {
    id: mail.id,
    from: job?.to ?? 'Corner',
    ...(mail.subject ? { subject: mail.subject } : {}),
    text: mail.body ?? '',
    ...(mail.created_at ? { at: mail.created_at } : {}),
    ...(job ? { job: job.id } : {})
  }
}

/** `settle` records what was told, once the replies are on their way to the client. */
async function agentStops(
  jobs: readonly SentJob[]
): Promise<{ stops: Reply[]; settle: () => Promise<unknown> }> {
  const told: SentJob[] = []
  const settle = () => Promise.all(told.map(saveJob))
  const open = jobs.filter((job) => job.kind === 'agent' && job.told !== 'done')
  if (open.length === 0) {
    return { stops: [], settle }
  }
  const { agents } = (await orcaCliResult(['agent', 'list'])) as { agents: AgentRow[] }
  const stops: Reply[] = []
  for (const job of open) {
    const agent = agents.find((row) => row.orcaSessionId === job.id)
    const state = agent?.state ?? ''
    const said = STOPPED[state]
    const since = agent?.updatedAt ?? 0
    if (said && state !== job.told && since >= job.sentAt + LAUNCH_GRACE_MS) {
      told.push({ ...job, told: state })
      stops.push({
        id: `${job.id}:${state}:${since}`,
        from: job.to,
        subject: job.subject,
        text: `${job.to} ${said}. Last words: ${agent?.lastAssistantMessage ?? '(none)'}\nRead it all with read_thread orca_session_id:${job.id}.`,
        at: new Date(since).toISOString(),
        job: job.id
      })
    } else if (!said && job.told) {
      // It works again, so its next stop is news.
      told.push({ ...job, told: undefined })
    }
  }
  return { stops, settle }
}

/** Replies from bots and stops of started agents. `peek` leaves them unread for the next call. */
export async function collectReplies(waitMs: number, peek = false): Promise<Reply[]> {
  const mailbox = outsideMailbox()
  if (!mailbox) {
    throw new Error('This chat lives in Corner, so replies reach it by themselves.')
  }
  const deadline = Date.now() + waitMs
  for (;;) {
    const jobs = await listJobs()
    const { stops, settle } = await agentStops(jobs)
    const left = deadline - Date.now()
    const watchesAgents = jobs.some((job) => job.kind === 'agent' && job.told !== 'done')
    const slice = watchesAgents ? Math.min(left, AGENT_POLL_MS) : left
    const wait =
      stops.length === 0 && slice >= 1_000 ? ['--wait', '--timeout-ms', String(slice)] : []
    const mail = await readMail(mailbox, [...(peek ? ['--peek'] : []), ...wait]).catch((error) => {
      if (stops.length === 0) {
        throw error
      }
      return []
    })
    if (!peek) {
      await settle()
    }
    const replies = [...mail.map((entry) => toReply(entry, jobs)), ...stops]
    if (replies.length > 0 || deadline - Date.now() < 1_000) {
      return replies
    }
  }
}

/** The newest mail again, read or not, for a client whose last answer never arrived. */
export async function recentReplies(): Promise<Reply[]> {
  const mailbox = outsideMailbox()
  if (!mailbox) {
    return []
  }
  const [jobs, { messages }] = await Promise.all([
    listJobs(),
    orcaCliResult([
      'orchestration',
      'inbox',
      '--terminal',
      mailbox,
      '--full',
      '--limit',
      '10'
    ]) as Promise<{ messages: Mail[] }>
  ])
  return messages.map((entry) => toReply(entry, jobs))
}

/** Added to every other tool's answer, so a client that moved on still learns a reply is in. */
export async function waitingRepliesNote(): Promise<string | null> {
  if (!outsideMailbox() || (await listJobs()).length === 0) {
    return null
  }
  const replies = await collectReplies(0, true).catch(() => [])
  return replies.length === 0
    ? null
    : `[Corner: ${replies.length} unread ${replies.length === 1 ? 'reply' : 'replies'} from ${[...new Set(replies.map((reply) => reply.from))].join(', ')}. Read ${replies.length === 1 ? 'it' : 'them'} with wait_for_replies.]`
}
