// NeXus canvas: the files around a mockup, its notes (`.comments/`) and its kept versions
// (`v<n>.html` beside it).
import { useCallback, useEffect, useMemo, useState } from 'react'
import { basename, dirname, joinPath } from '@/lib/path'
import {
  addLienzoComment,
  loadLienzoComments,
  setLienzoCommentStatus,
  type LienzoComment
} from './lienzo-comments'
import { nextVersionName } from './lienzo-document'
import type { LienzoPin } from './use-lienzo-frame'

const VERSION_NAME = /^v(\d+)\.html?$/i

export function useLienzoFiles(
  mockupPath: string,
  connectionId: string | undefined
): {
  notes: LienzoComment[]
  pins: LienzoPin[]
  addNote: (input: { anchor: number; element: string; text: string }) => Promise<boolean>
  toggleNote: (note: LienzoComment) => Promise<void>
  versions: string[]
  saveVersion: (content: string) => Promise<string | null>
  readVersion: (name: string) => Promise<string | null>
  refresh: () => void
} {
  const [notes, setNotes] = useState<LienzoComment[]>([])
  const [versions, setVersions] = useState<string[]>([])
  const [nonce, setNonce] = useState(0)
  const folder = dirname(mockupPath)
  const scope = useMemo(() => (connectionId ? { connectionId } : {}), [connectionId])

  useEffect(() => {
    let cancelled = false
    void loadLienzoComments(mockupPath, connectionId).then((loaded) => {
      if (!cancelled) {
        setNotes(loaded)
      }
    })
    void window.api.fs
      .readDir({ dirPath: folder, ...scope })
      .then((entries) =>
        entries
          .filter((entry) => !entry.isDirectory && VERSION_NAME.test(entry.name))
          .map((entry) => entry.name)
          .sort((a, b) => Number(VERSION_NAME.exec(b)?.[1]) - Number(VERSION_NAME.exec(a)?.[1]))
      )
      .catch(() => [] as string[])
      .then((names) => {
        if (!cancelled) {
          setVersions(names)
        }
      })
    return () => {
      cancelled = true
    }
  }, [mockupPath, connectionId, folder, scope, nonce])

  const refresh = useCallback(() => setNonce((value) => value + 1), [])

  const pins = useMemo(() => {
    // Numbered like the notes list: every open note counts, pinned or not.
    return notes
      .filter((note) => note.status === 'open')
      .map((note, index) => ({
        n: index + 1,
        id: note.anchor ?? -1,
        client: note.from === 'client',
        ...(note.selector ? { selector: note.selector } : {})
      }))
      .filter((pin) => pin.id >= 0 || pin.selector !== undefined)
  }, [notes])

  const addNote = useCallback(
    async (input: { anchor: number; element: string; text: string }): Promise<boolean> => {
      const ok = await addLienzoComment(mockupPath, { ...input, author: 'owner' }, connectionId)
      refresh()
      return ok
    },
    [mockupPath, connectionId, refresh]
  )

  const toggleNote = useCallback(
    async (note: LienzoComment): Promise<void> => {
      await setLienzoCommentStatus(note, note.status === 'open' ? 'resolved' : 'open', connectionId)
      refresh()
    },
    [connectionId, refresh]
  )

  const saveVersion = useCallback(
    async (content: string): Promise<string | null> => {
      const name = nextVersionName(versions)
      try {
        const result = await window.api.fs.writeFile({
          filePath: joinPath(folder, name),
          content,
          ...scope
        })
        refresh()
        return result.ok ? name : null
      } catch {
        return null
      }
    },
    [versions, folder, scope, refresh]
  )

  const readVersion = useCallback(
    async (name: string): Promise<string | null> => {
      try {
        const file = await window.api.fs.readFile({
          filePath: joinPath(folder, basename(name)),
          ...scope
        })
        return file.isBinary ? null : file.content
      } catch {
        return null
      }
    },
    [folder, scope]
  )

  return { notes, pins, addNote, toggleNote, versions, saveVersion, readVersion, refresh }
}
