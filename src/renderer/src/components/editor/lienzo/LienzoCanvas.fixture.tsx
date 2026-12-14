import { defineFixture } from '../../../component-fixtures/component-fixture'
import type { OpenFile } from '@/store/slices/editor/types/open-file'
import { LienzoCanvas } from './LienzoCanvas'

const MOCKUP = `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><style>
body{margin:0;min-height:100vh;background:linear-gradient(135deg,#0b1020,#1e1b4b);color:#f8fafc;font:16px/1.5 system-ui;display:flex;align-items:center;justify-content:center}
main{max-width:640px;display:flex;flex-direction:column;gap:18px;padding:40px}
h1{font-size:56px;line-height:1.05;margin:0;letter-spacing:-.02em}
p{color:#cbd5e1;margin:0;font-size:18px}
a{align-self:flex-start;padding:12px 20px;border-radius:14px;background:#22d3ee;color:#0b1020;font-weight:600;text-decoration:none}
</style></head><body><main><h1>Entrena con cabeza</h1><p>Clases de boxeo para todos los niveles.</p><a href="#">Reserva tu clase</a></main></body></html>`

const FILE = {
  id: 'lienzo-fixture',
  filePath: '/projects/enigma/.artefactos/landing/index.html',
  relativePath: '.artefactos/landing/index.html',
  worktreeId: 'wt-1',
  language: 'html',
  isDirty: false,
  mode: 'edit'
} as OpenFile

const NOTE = `---
thread: n1
status: open
author: owner
created: 2026-12-14T07:00:00.000Z
anchor: 7
element: p
from: owner
---

<comment id="n1" author="owner" created_at="2026-12-14T07:00:00.000Z">Más grande y en dos líneas</comment>
`

function stubFiles(): void {
  const fs = window.api.fs
  fs.pathExists = async () => true
  fs.readDir = async ({ dirPath }) =>
    dirPath.endsWith('.comments')
      ? [{ name: 'n1.md', isDirectory: false, isSymlink: false }]
      : [{ name: 'v1.html', isDirectory: false, isSymlink: false }]
  fs.readFile = async () => ({ content: NOTE, isBinary: false })
}

function frame(): React.JSX.Element {
  return (
    <div style={{ height: 720 }}>
      <LienzoCanvas
        file={FILE}
        content={MOCKUP}
        onContentChange={() => {}}
        onSave={async () => true}
      />
    </div>
  )
}

const settle = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

export const selected = defineFixture({
  width: 1280,
  setup: stubFiles,
  render: frame,
  interact: async (root) => {
    await settle(600)
    root
      .querySelector('iframe')
      ?.contentWindow?.postMessage({ source: 'nx-lienzo-host', type: 'select', id: 7 }, '*')
    await settle(300)
  }
})

export const notes = defineFixture({
  width: 1280,
  setup: stubFiles,
  render: frame,
  interact: async (root) => {
    await settle(400)
    root.querySelectorAll<HTMLButtonElement>('button[aria-pressed]')[7]?.click()
    await settle(400)
  }
})
