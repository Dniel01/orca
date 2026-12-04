import type { RefObject } from 'react'
import {
  appendNativeChatDraftCache,
  readNativeChatDraftCache,
  writeNativeChatDraftCache
} from '@/components/native-chat/drafts/native-chat-draft-views'
import type { NativeChatComposerInput } from '@/components/native-chat/composer/editor/native-chat-composer-input'
import {
  edesignCommentInsertion,
  edesignCommentToken,
  withoutEdesignComment
} from './edesign-comment-token'

type CommentComposer = {
  scopeKey: string
  input: () => NativeChatComposerInput | null
}

let target: CommentComposer | null = null

export function registerEdesignCommentComposer(
  scopeKey: string,
  inputRef: RefObject<NativeChatComposerInput | null>
): () => void {
  const entry: CommentComposer = { scopeKey, input: () => inputRef.current }
  target = entry
  return () => {
    if (target === entry) {
      target = null
    }
  }
}

/** Puts the comment chip at the caret, or at the end of the draft when the box is not ready. */
export function insertEdesignCommentToken(id: string): void {
  const current = target
  const token = edesignCommentToken(id)
  if (!current) {
    return
  }
  const input = current.input()
  if (input?.insertText && !input.disabled && !input.value.includes(token)) {
    const before = input.value.slice(0, input.selectionStart)
    const after = input.value.slice(input.selectionEnd)
    try {
      input.insertText(edesignCommentInsertion(before, after, id))
      return
    } catch {
      // The editor can reject the chip while it is mounting; the draft still keeps it.
    }
  }
  if (!input?.value.includes(token)) {
    appendNativeChatDraftCache(current.scopeKey, ` ${token}`)
  }
}

export function stripEdesignCommentToken(id: string): void {
  const current = target
  const input = current?.input()
  if (!current || !input) {
    return
  }
  const token = edesignCommentToken(id)
  const stored = readNativeChatDraftCache(current.scopeKey)
  const source = stored.includes(token) ? stored : input.value
  const stripped = withoutEdesignComment(source, id)
  const next = stripped.trim() === '' ? '' : stripped
  if (next === source && input.value === next) {
    return
  }
  // The editor's value write does not notify the draft, and the chip is drawn from the draft.
  writeNativeChatDraftCache(current.scopeKey, next)
  if (input.value !== next) {
    input.value = next
  }
}
