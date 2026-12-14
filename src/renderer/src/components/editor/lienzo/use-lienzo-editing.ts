// NeXus canvas: every hand edit is written straight into the tab's text, so the file turns unsaved,
// the code view shows it and the app's own save keeps it. The live page is not rebuilt for its own
// edits; only a change from elsewhere (code view, an agent, undo, a version) reloads it.
import { useCallback, useEffect, useRef, useState } from 'react'
import { applyLienzoEdits, type LienzoEdit } from './lienzo-document'

const UNDO_LIMIT = 100

export function useLienzoEditing({
  content,
  onContentChange
}: {
  content: string
  onContentChange: (content: string) => void
}): {
  pageSource: string
  apply: (id: number, edit: LienzoEdit) => void
  replace: (next: string) => void
  undo: () => void
  canUndo: boolean
  /** Make the next page build use the tab's text as it is now. */
  resync: () => void
} {
  const [pageSource, setPageSource] = useState(content)
  const emitted = useRef<string | null>(null)
  const contentRef = useRef(content)
  contentRef.current = content
  const history = useRef<string[]>([])
  const [depth, setDepth] = useState(0)
  const remember = (before: string): void => {
    history.current = [...history.current.slice(-(UNDO_LIMIT - 1)), before]
    setDepth(history.current.length)
  }

  useEffect(() => {
    if (content !== emitted.current) {
      setPageSource(content)
    }
  }, [content])

  const apply = useCallback(
    (id: number, edit: LienzoEdit): void => {
      const before = contentRef.current
      const next = applyLienzoEdits(before, new Map([[id, edit]]))
      if (next === before) {
        return
      }
      remember(before)
      emitted.current = next
      onContentChange(next)
    },
    [onContentChange]
  )

  const replace = useCallback(
    (next: string): void => {
      remember(contentRef.current)
      emitted.current = null
      onContentChange(next)
    },
    [onContentChange]
  )

  const undo = useCallback((): void => {
    const previous = history.current.at(-1)
    if (previous === undefined) {
      return
    }
    history.current = history.current.slice(0, -1)
    setDepth(history.current.length)
    emitted.current = null
    onContentChange(previous)
  }, [onContentChange])

  const resync = useCallback((): void => setPageSource(contentRef.current), [])

  return { pageSource, apply, replace, undo, canUndo: depth > 0, resync }
}
