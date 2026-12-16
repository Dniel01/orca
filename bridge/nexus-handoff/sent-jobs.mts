import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { outsideMailbox } from './outside-caller.mts'

/** What this client handed to Corner, kept on disk because Grok opens a new connector per call. */
export type SentJob = {
  /** The mail's id, or the agent thread's session id. */
  id: string
  kind: 'bot' | 'agent'
  to: string
  subject: string
  sentAt: number
  /** The agent state last told to the client, so each change is told once. */
  told?: string
}

const KEPT_MS = 14 * 24 * 60 * 60 * 1000

function jobsDir(): string | null {
  const mailbox = outsideMailbox()
  return mailbox
    ? path.join(
        os.homedir(),
        '.local/share/nexus-orca-http/encargos',
        mailbox.slice('outside:'.length)
      )
    : null
}

/** One file per job: two connectors of one client never overwrite each other's. */
export async function saveJob(job: SentJob): Promise<void> {
  const dir = jobsDir()
  if (!dir || !/^[\w-]+$/.test(job.id)) {
    return
  }
  await fs.mkdir(dir, { recursive: true, mode: 0o700 })
  const file = path.join(dir, `${job.id}.json`)
  const draft = `${file}.${process.pid}.tmp`
  await fs.writeFile(draft, JSON.stringify(job), { mode: 0o600 })
  await fs.rename(draft, file)
}

/** Newest first; jobs older than two weeks are forgotten. */
export async function listJobs(): Promise<SentJob[]> {
  const dir = jobsDir()
  const names = dir ? await fs.readdir(dir).catch(() => [] as string[]) : []
  const jobs: SentJob[] = []
  for (const name of names.filter((entry) => entry.endsWith('.json'))) {
    const file = path.join(dir!, name)
    try {
      const job = JSON.parse(await fs.readFile(file, 'utf8')) as SentJob
      if (Date.now() - job.sentAt > KEPT_MS) {
        await fs.rm(file, { force: true })
      } else {
        jobs.push(job)
      }
    } catch {
      // Being replaced or half gone: the next read has it.
    }
  }
  return jobs.sort((a, b) => b.sentAt - a.sentAt)
}
