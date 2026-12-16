// NeXus: how a bot's closing report on a handoff reads to whoever sent it.
import type { BotRequestRecord } from './bot-request-view'

const REPORT_MAX = 6000

/** NeXus: a bot's closing report on a handoff, passed to whoever sent it. */
export function botRequestReportText(record: BotRequestRecord, report: string): string {
  const bot = record.toBotName
  if (!report) {
    return `${bot} finished its turn on your ${record.purpose} and left no closing message. Ask ${bot} for the result if its earlier reply didn't give it.`
  }
  const text = report.length > REPORT_MAX ? `${report.slice(0, REPORT_MAX)}…` : report
  return `${bot} finished its turn on your ${record.purpose} and reports:\n\n${text}\n\nCarry on from here: pass the result on, tell your owner where it stands, or send ${bot} what is still missing.`
}

/** NeXus: the bot had replied to the handoff, then its work failed. */
export function botRequestFailedAfterReplyText(record: BotRequestRecord, failure: string): string {
  const bot = record.toBotName
  return `${bot} stopped with an error while working on your ${record.purpose}${failure ? `: ${failure}` : '.'}\n\nIt had replied to you before, but the work is not finished. Send ${bot} a message to pick it up again, or tell your owner it stopped.`
}
