// NeXus canvas: "New canvas" makes a mockup artifact in the project, `.artefactos/lienzo-<n>/`,
// with its page and its artifact card, and opens it on the canvas.
import { translate } from '@/i18n/i18n'
import { joinPath } from '@/lib/path'
import { useAppStore } from '@/store'
import { createUntitledFileInActiveWorkspace } from '@/store/slices/editor/opening/untitled-file-creation'
import {
  createRuntimePath,
  writeRuntimeFile
} from '@/runtime/files/mutations/runtime-file-mutation-client'
import { runtimePathExists } from '@/runtime/files/metadata/runtime-file-metadata-client'

const STARTER_PAGE = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Maqueta</title>
<style>
  :root { --bg: #0d0f12; --fg: #f4f4f5; --muted: #a1a1aa; --accent: #22d3ee; --radius: 14px; }
  * { box-sizing: border-box; margin: 0; }
  body { min-height: 100vh; background: var(--bg); color: var(--fg); font: 16px/1.5 ui-sans-serif, system-ui, sans-serif; display: flex; align-items: center; justify-content: center; padding: 48px 24px; }
  main { max-width: 720px; display: flex; flex-direction: column; gap: 20px; }
  .kicker { font-size: 12px; letter-spacing: .12em; text-transform: uppercase; color: var(--accent); }
  h1 { font-size: clamp(36px, 6vw, 64px); line-height: 1.05; letter-spacing: -0.02em; }
  p { color: var(--muted); font-size: 18px; }
  a.cta { align-self: flex-start; padding: 12px 20px; border-radius: var(--radius); background: var(--fg); color: var(--bg); text-decoration: none; font-weight: 600; }
</style>
</head>
<body>
<main>
  <span class="kicker">Maqueta nueva</span>
  <h1>Un punto de partida en blanco</h1>
  <p>Pide a un agente que la diseñe, o elige cualquier parte y cámbiala a mano en el panel de propiedades.</p>
  <a class="cta" href="#">Botón de ejemplo</a>
</main>
</body>
</html>
`

function artifactCard(name: string): string {
  return `---\ntitle: ${name}\nkind: mockup\nstatus: 0\ntags: [maqueta]\n---\n\nMaqueta en el lienzo: \`index.html\`.\n`
}

export async function openNewLienzoMockup(groupId?: string): Promise<void> {
  await createUntitledFileInActiveWorkspace(
    useAppStore.getState,
    groupId,
    async (context) => {
      const root = joinPath(context.worktreePath, '.artefactos')
      // Writes only to the host that owns this workspace, as Orca's own new files do.
      const assertCurrent = context.assertOperationCurrent
      if (!assertCurrent) {
        throw new Error(translate('lienzo.newFailed', "Couldn't create the canvas."))
      }
      let name = ''
      for (let n = 1; n <= 500; n += 1) {
        assertCurrent()
        if (!(await runtimePathExists(context, joinPath(root, `lienzo-${n}`)))) {
          name = `lienzo-${n}`
          break
        }
      }
      if (!name) {
        throw new Error(translate('lienzo.newFailed', "Couldn't create the canvas."))
      }
      const folder = joinPath(root, name)
      if (!(await runtimePathExists(context, root))) {
        await createRuntimePath(context, root, 'directory')
      }
      await createRuntimePath(context, folder, 'directory')
      const page = joinPath(folder, 'index.html')
      await writeRuntimeFile(context, page, STARTER_PAGE)
      await writeRuntimeFile(context, joinPath(folder, 'index.md'), artifactCard(name))
      // Opened here, not returned: a returned file counts as untitled and its first save asks for a name.
      useAppStore.getState().openFile(
        {
          filePath: page,
          relativePath: `.artefactos/${name}/index.html`,
          worktreeId: context.worktreeId,
          language: 'html',
          mode: 'edit'
        },
        { preview: false, targetGroupId: groupId, focusEditor: true }
      )
      return null
    },
    translate('lienzo.newFailed', "Couldn't create the canvas.")
  )
}
