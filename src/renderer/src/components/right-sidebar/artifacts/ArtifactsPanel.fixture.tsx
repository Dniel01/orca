import { defineFixture } from '../../../component-fixtures/component-fixture'
import type { AppState } from '@/store/types'
import ArtifactsPanel from './ArtifactsPanel'

const dir = (name: string): { name: string; isDirectory: boolean; isSymlink: boolean } => ({
  name,
  isDirectory: true,
  isSymlink: false
})
const file = (name: string): { name: string; isDirectory: boolean; isSymlink: boolean } => ({
  name,
  isDirectory: false,
  isSymlink: false
})

const TREE: Record<string, ReturnType<typeof dir>[]> = {
  '/p/.artefactos': [dir('plan-web'), dir('decisiones')],
  '/p/.artefactos/plan-web': [file('index.md'), dir('pantallas'), dir('reservas')],
  '/p/.artefactos/plan-web/pantallas': [file('index.md'), dir('inicio')],
  '/p/.artefactos/plan-web/pantallas/inicio': [
    file('index.md'),
    file('index.html'),
    dir('.comments')
  ],
  '/p/.artefactos/plan-web/pantallas/inicio/.comments': [file('a.md'), file('b.md')],
  '/p/.artefactos/plan-web/reservas': [file('index.md')],
  '/p/.artefactos/decisiones': [file('index.md')]
}

const INDEX: Record<string, string> = {
  'plan-web': '---\ntitle: Web de Enigma\nkind: spec\ntags: [web]\n---\n',
  pantallas: '---\ntitle: Pantallas\nkind: group\n---\n',
  inicio: '---\ntitle: Inicio\nkind: mockup\ntags: [landing, aprobada]\n---\n',
  reservas: '---\ntitle: Reservar una clase\nkind: story\nstatus: 1\ntags: [reservas]\n---\n',
  decisiones: '---\ntitle: Decisiones\nkind: decision\n---\n',
  '.comments': '---\nthread: a\nstatus: open\n---\n'
}

const store = {
  activeWorktreeId: 'wt-1',
  activeWorkspaceKey: null,
  getKnownWorktreeById: () => ({ path: '/p', displayName: 'Enigma Boxing' })
} as unknown as Partial<AppState>

export const tree = defineFixture({
  width: 320,
  store,
  setup: () => {
    const fs = window.api.fs
    fs.pathExists = async () => true
    fs.readDir = async ({ dirPath }) => TREE[dirPath] ?? []
    fs.readFile = async ({ filePath }) => {
      const parts = filePath.split('/')
      return { content: INDEX[parts.at(-2) ?? ''] ?? '', isBinary: false }
    }
  },
  render: () => (
    <div style={{ height: 420, display: 'flex' }}>
      <ArtifactsPanel />
    </div>
  ),
  interact: () => new Promise((resolve) => setTimeout(resolve, 500))
})
