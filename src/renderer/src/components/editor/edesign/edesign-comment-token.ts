import { translate } from '@/i18n/i18n'
import { basename } from '@/lib/path'
import { getEdesignChatNotes, type EdesignChatNote } from './edesign-chat-notes'

const COMMENT = /\[Comment\]\(orca-comment:([0-9a-f-]{1,80})\)/g

export function edesignCommentToken(id: string): string {
  return `[Comment](orca-comment:${id})`
}

export function edesignCommentIds(text: string): string[] {
  return [...text.matchAll(new RegExp(COMMENT.source, 'g'))].flatMap((match) =>
    match[1] ? [match[1]] : []
  )
}

export function splitEdesignComments(text: string): (string | { id: string })[] {
  const parts: (string | { id: string })[] = []
  let last = 0
  for (const match of text.matchAll(new RegExp(COMMENT.source, 'g'))) {
    if (match.index > last) {
      parts.push(text.slice(last, match.index))
    }
    parts.push({ id: match[1] ?? '' })
    last = match.index + match[0].length
  }
  if (last < text.length) {
    parts.push(text.slice(last))
  }
  return parts
}

/** Spaces keep the chip off the words on either side of the caret. */
export function edesignCommentInsertion(before: string, after: string, id: string): string {
  const token = edesignCommentToken(id)
  return `${before && !/\s$/.test(before) ? ' ' : ''}${token}${/^\s/.test(after) ? '' : ' '}`
}

export function withoutEdesignComment(text: string, id: string): string {
  const token = edesignCommentToken(id)
  return text.replaceAll(`${token} `, '').replaceAll(token, '')
}

export function formatEdesignComment(note: EdesignChatNote): string {
  return translate('edesign.noteForAgent', 'Element {{names}} on {{file}}: {{text}}', {
    names: note.nodes.map((node) => `${node.name} (id ${node.id})`).join(', '),
    file: basename(note.filePath),
    text: note.text
  })
}

/** The text the agent reads: each chip in the draft becomes its comment. */
export function expandEdesignCommentTokens(text: string): string {
  const notes = getEdesignChatNotes()
  return text.replace(new RegExp(COMMENT.source, 'g'), (token, id: string) => {
    const note = notes.find((item) => item.id === id)
    return note ? formatEdesignComment(note) : token
  })
}
