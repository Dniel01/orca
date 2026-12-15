// The naming dialog outlives the menu that opens it, so its request is kept here and drawn by the Bots section.
import { useSyncExternalStore } from 'react'
import type { BotRef } from '@/lib/bot-hosts'

let request: BotRef | null = null
const listeners = new Set<() => void>()

function publish(next: BotRef | null): void {
  request = next
  for (const listener of listeners) {
    listener()
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function openBotLeadDialog(bot: BotRef): void {
  publish({ id: bot.id, hostId: bot.hostId })
}

export function closeBotLeadDialog(): void {
  publish(null)
}

export function useBotLeadDialogRequest(): BotRef | null {
  return useSyncExternalStore(subscribe, () => request)
}
