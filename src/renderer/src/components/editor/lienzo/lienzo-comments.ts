// NeXus canvas: notes pinned to a mockup's elements, kept beside the mockup as Traycer keeps its
// threads, so any agent reads them as plain files: `<artifact>/.comments/<thread>.md`.
import { createNonSecureContextUuid } from '../../../../../shared/identifiers/non-secure-context-uuid'
import { dirname, joinPath } from '@/lib/path'

export const LIENZO_COMMENTS_FOLDER = '.comments'

export type LienzoComment = {
  thread: string
  status: 'open' | 'resolved'
  author: string
  created: string
  /** The canvas number of the element it is pinned to; null when the element is gone. */
  anchor: number | null
  /** How the element read when the note was left (tag and class), for agents. */
  element: string
  /** Who left it: the owner on the canvas, or a client through a shared link. */
  from: 'owner' | 'client'
  /** A client's note, brought from a shared link: the element's CSS selector there. */
  selector: string
  text: string
  path: string
}

function frontmatter(markdown: string): Record<string, string> {
  const block = /^---\r?\n([\s\S]*?)\r?\n---/.exec(markdown)?.[1] ?? ''
  const fields: Record<string, string> = {}
  for (const line of block.split(/\r?\n/)) {
    const separator = line.indexOf(':')
    if (separator > 0) {
      fields[line.slice(0, separator).trim()] = line
        .slice(separator + 1)
        .trim()
        .replace(/^["']|["']$/g, '')
    }
  }
  return fields
}

function commentText(markdown: string): string {
  const body = markdown.replace(/^---[\s\S]*?---\s*/, '')
  const tagged = [...body.matchAll(/<comment[^>]*>([\s\S]*?)<\/comment>/g)].map((match) =>
    (match[1] ?? '').trim()
  )
  return tagged.length > 0 ? tagged.join('\n\n') : body.trim()
}

export function parseLienzoComment(markdown: string, path: string): LienzoComment | null {
  const fields = frontmatter(markdown)
  if (!fields.thread) {
    return null
  }
  const anchor = Number(fields.anchor)
  return {
    thread: fields.thread,
    status: fields.status === 'resolved' ? 'resolved' : 'open',
    author: fields.author || 'owner',
    created: fields.created || '',
    anchor: Number.isInteger(anchor) && anchor >= 0 ? anchor : null,
    element: fields.element || '',
    from: fields.from === 'client' ? 'client' : 'owner',
    selector: fields.selector || '',
    text: commentText(markdown),
    path
  }
}

function escapeYaml(value: string): string {
  return JSON.stringify(value)
}

export function lienzoCommentMarkdown(comment: Omit<LienzoComment, 'path' | 'selector'>): string {
  const id = createNonSecureContextUuid()
  return [
    '---',
    `thread: ${comment.thread}`,
    `status: ${comment.status}`,
    `author: ${escapeYaml(comment.author)}`,
    `created: ${comment.created}`,
    `anchor: ${comment.anchor ?? ''}`,
    `element: ${escapeYaml(comment.element)}`,
    `from: ${comment.from}`,
    '---',
    '',
    `<quoted_section>${comment.element}</quoted_section>`,
    '',
    `<comment id="${id}" author=${escapeYaml(comment.author)} created_at="${comment.created}">`,
    comment.text,
    '</comment>',
    ''
  ].join('\n')
}

export function lienzoCommentsFolder(mockupPath: string): string {
  return joinPath(dirname(mockupPath), LIENZO_COMMENTS_FOLDER)
}

export async function loadLienzoComments(
  mockupPath: string,
  connectionId?: string
): Promise<LienzoComment[]> {
  const folder = lienzoCommentsFolder(mockupPath)
  const scope = connectionId ? { connectionId } : {}
  try {
    if (!(await window.api.fs.pathExists({ filePath: folder, ...scope }))) {
      return []
    }
    const entries = await window.api.fs.readDir({ dirPath: folder, ...scope })
    const comments = await Promise.all(
      entries
        .filter((entry) => !entry.isDirectory && entry.name.endsWith('.md'))
        .map(async (entry) => {
          const path = joinPath(folder, entry.name)
          const file = await window.api.fs.readFile({ filePath: path, ...scope })
          return file.isBinary ? null : parseLienzoComment(file.content, path)
        })
    )
    return comments
      .filter((comment): comment is LienzoComment => comment !== null)
      .sort((a, b) => a.created.localeCompare(b.created))
  } catch {
    return []
  }
}

export async function addLienzoComment(
  mockupPath: string,
  input: { anchor: number; element: string; text: string; author: string },
  connectionId?: string
): Promise<boolean> {
  const folder = lienzoCommentsFolder(mockupPath)
  const scope = connectionId ? { connectionId } : {}
  const thread = createNonSecureContextUuid()
  try {
    await window.api.fs.createDir({ dirPath: folder, ...scope }).catch(() => undefined)
    const result = await window.api.fs.writeFile({
      filePath: joinPath(folder, `${thread}.md`),
      content: lienzoCommentMarkdown({
        thread,
        status: 'open',
        author: input.author,
        created: new Date().toISOString(),
        anchor: input.anchor,
        element: input.element,
        from: 'owner',
        text: input.text
      }),
      ...scope
    })
    return result.ok
  } catch {
    return false
  }
}

export async function setLienzoCommentStatus(
  comment: LienzoComment,
  status: LienzoComment['status'],
  connectionId?: string
): Promise<boolean> {
  const scope = connectionId ? { connectionId } : {}
  try {
    const file = await window.api.fs.readFile({ filePath: comment.path, ...scope })
    if (file.isBinary) {
      return false
    }
    const content = file.content.replace(/^status:\s*\w+\s*$/m, `status: ${status}`)
    return (await window.api.fs.writeFile({ filePath: comment.path, content, ...scope })).ok
  } catch {
    return false
  }
}
