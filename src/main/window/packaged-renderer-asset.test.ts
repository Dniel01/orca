import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { resolveRendererAsset } from './packaged-renderer-asset'

it('keeps a renderer asset inside its directory', () => {
  const root = mkdtempSync(join(tmpdir(), 'orca-renderer-'))
  try {
    mkdirSync(join(root, 'edesign'))
    writeFileSync(join(root, 'edesign', 'index.html'), 'ok')
    expect(resolveRendererAsset(root, 'orca-renderer://bundle/edesign/index.html')).toBe(
      join(root, 'edesign', 'index.html')
    )
    expect(resolveRendererAsset(root, 'orca-renderer://bundle/edesign/..%2f..%2fsecret')).toBeNull()
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
