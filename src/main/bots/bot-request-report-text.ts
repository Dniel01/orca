// NeXus: how a bot's closing report on a handoff reads to whoever sent it.
import type { BotRequestRecord } from './bot-request-view'

const REPORT_MAX = 6000

/** NeXus: a bot's closing report on a handoff, passed to whoever sent it. */
export function botRequestReportText(record: BotRequestRecord, report: string): string {
  const bot = record.toBotName
  const text = report.length > REPORT_MAX ? `${report.slice(0, REPORT_MAX)}…` : report
  return `${bot} finished its turn on your ${record.purpose} and reports:\n\n${text}\n\nCarry on from here: pass the result on, tell your owner where it stands, or send ${bot} what is still missing.`
}
