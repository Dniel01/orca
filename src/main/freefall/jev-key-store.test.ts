import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { createJevKeyStore, type JevKeyCipher } from './jev-key-store'

const KEY = 'ff-test-key-not-real'
const dirs: string[] = []

function reverse(value: Buffer): Buffer {
  return Buffer.from(value.toReversed())
}

function cipher(available = true): JevKeyCipher {
  return {
    isEncryptionAvailable: () => available,
    encryptString: (plain) => reverse(Buffer.from(plain, 'utf8')),
    decryptString: (payload) => reverse(payload).toString('utf8')
  }
}

async function directory(): Promise<string> {
  const path = await mkdtemp(join(tmpdir(), 'freefall-jev-'))
  dirs.push(path)
  return path
}

afterEach(async () => {
  await Promise.all(dirs.splice(0).map((path) => rm(path, { recursive: true, force: true })))
})

describe('jev key store', () => {
  it('stores the key sealed and only reports whether it is saved', async () => {
    const path = join(await directory(), 'jev.enc')
    const store = createJevKeyStore({ path, cipher: cipher() })
    expect(store.saved()).toBe(false)
    await store.save(KEY)
    const onDisk = await readFile(path, 'utf8')
    expect(onDisk).not.toContain(KEY)
    expect(onDisk.startsWith('orca-freefall-jev-key:v1:encrypted:')).toBe(true)
    expect(store.peek()).toBe(KEY)
    expect(store.saved()).toBe(true)

    const again = createJevKeyStore({ path, cipher: cipher() })
    await again.load()
    expect(again.peek()).toBe(KEY)
    await again.clear()
    expect(again.saved()).toBe(false)
    expect(again.peek()).toBe('')
    await expect(readFile(path)).rejects.toThrow()
  })

  it('refuses to write the key when it cannot be sealed', async () => {
    const path = join(await directory(), 'jev.enc')
    const store = createJevKeyStore({ path, cipher: cipher(false) })
    await expect(store.save(KEY)).rejects.toThrow(/securely/)
    await expect(readFile(path)).rejects.toThrow()
    expect(store.saved()).toBe(false)
  })
})
