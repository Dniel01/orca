import { defineFixture } from '../../../../component-fixtures/component-fixture'
import type { AppState } from '@/store/types'
import { NativeChatMockupPiece } from './NativeChatMockupPiece'

const MOCKUP = `<!DOCTYPE html><html><head><style>
body{margin:0;min-height:100vh;background:linear-gradient(135deg,#0b1020,#1e1b4b);color:#f8fafc;font:16px/1.5 system-ui;display:flex;align-items:center;justify-content:center}
main{max-width:640px;display:flex;flex-direction:column;gap:18px;padding:40px}
h1{font-size:56px;margin:0}
.cta{align-self:flex-start;padding:12px 20px;border-radius:14px;background:#22d3ee;color:#0b1020;font-weight:600;text-decoration:none;transition:transform .2s}
.cta:hover{transform:translateY(-2px)}
</style></head><body><main><h1>Entrena con cabeza</h1><p>Clases de boxeo.</p><a class="cta" href="#">Reserva tu clase</a></main></body></html>`

const OWNER = { target: { kind: 'local' as const }, sessionId: 's1', worktreeId: 'wt-1' }

const store = {
  getKnownWorktreeById: () => ({ path: '/projects/enigma' })
} as unknown as Partial<AppState>

function setup(): void {
  window.api.fs.readFile = async () => ({ content: MOCKUP, isBinary: false })
}

const settle = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

export const button = defineFixture({
  width: 640,
  store,
  setup,
  render: () => (
    <NativeChatMockupPiece
      owner={OWNER}
      file=".artefactos/landing/index.html"
      select=".cta"
      title="Botón de reserva"
      width={1280}
    />
  ),
  interact: () => settle(800)
})

export const firstScreen = defineFixture({
  width: 640,
  store,
  setup,
  render: () => (
    <NativeChatMockupPiece
      owner={OWNER}
      file=".artefactos/landing/index.html"
      select={null}
      title="Landing"
      width={1280}
    />
  ),
  interact: () => settle(800)
})
