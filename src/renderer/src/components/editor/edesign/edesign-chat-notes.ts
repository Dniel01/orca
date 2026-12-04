import { createNonSecureContextUuid } from '../../../../../shared/identifiers/non-secure-context-uuid'

export type EdesignChatNote = {
  id: string
  filePath: string
  nodes: readonly { id: number | string; name: string }[]
  text: string
}

type Sender = (text: string) => Promise<boolean>

let notes: readonly EdesignChatNote[] = []
let sender: Sender | null = null
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) {
    listener()
  }
}

export function subscribeEdesignChatNotes(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function getEdesignChatNotes(): readonly EdesignChatNote[] {
  return notes
}

export function addEdesignChatNote(note: Omit<EdesignChatNote, 'id'>): EdesignChatNote {
  const next = { ...note, id: createNonSecureContextUuid() }
  notes = [...notes, next]
  emit()
  return next
}

export function removeEdesignChatNotes(ids: readonly string[]): void {
  const drop = new Set(ids)
  notes = notes.filter((note) => !drop.has(note.id))
  emit()
}

export function takeEdesignChatNotes(): readonly EdesignChatNote[] {
  const taken = notes
  notes = []
  emit()
  return taken
}

export function restoreEdesignChatNotes(back: readonly EdesignChatNote[]): void {
  if (back.length === 0) {
    return
  }
  notes = [...back, ...notes]
  emit()
}

export function registerEdesignChatSender(next: Sender): () => void {
  sender = next
  return () => {
    if (sender === next) {
      sender = null
    }
  }
}

/** One comment, straight from the canvas box, with nothing left in the composer. */
export function sendEdesignChatText(text: string): Promise<boolean> {
  if (!sender || text.trim() === '') {
    return Promise.resolve(false)
  }
  return sender(text)
}

/** Send these notes as one chat message. They stay in the list until the chat accepts them. */
export async function sendEdesignChatNotes(ids: readonly string[], text: string): Promise<boolean> {
  const pending = notes.filter((note) => ids.includes(note.id))
  if (pending.length === 0) {
    return false
  }
  const accepted = await sendEdesignChatText(text)
  if (!accepted) {
    return false
  }
  const sent = new Set(ids)
  notes = notes.filter((note) => !sent.has(note.id))
  emit()
  return true
}
