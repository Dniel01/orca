import { readFile, rm } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import {
  credentialFileExists,
  inCredentialFileOrder,
  writeCredentialEnvelope
} from '../credentials/credential-file-io'
import { getSecretStore } from '../../shared/secure-storage/secret-store'

const FILE_NAME = 'freefall-jev-key.enc'
const ENVELOPE_PREFIX = 'orca-freefall-jev-key:v1:encrypted:'

export type JevKeyCipher = {
  isEncryptionAvailable(): boolean
  encryptString(plainText: string): Buffer
  decryptString(payload: Buffer): string
}

export type JevKeyStoreOptions = {
  path?: string
  cipher?: JevKeyCipher
}

export type JevKeyStore = {
  load(): Promise<void>
  save(key: string): Promise<void>
  clear(): Promise<void>
  peek(): string
  saved(): boolean
}

function encode(payload: Buffer): string {
  return `${ENVELOPE_PREFIX}${payload.toString('base64')}`
}

function decode(raw: Buffer): Buffer {
  const text = raw.toString('utf8')
  if (!text.startsWith(ENVELOPE_PREFIX)) {
    throw new Error('TypeSafe key could not be decrypted')
  }
  return Buffer.from(text.slice(ENVELOPE_PREFIX.length), 'base64')
}

export function createJevKeyStore(options: JevKeyStoreOptions = {}): JevKeyStore {
  const path = options.path ?? join(homedir(), '.orca', FILE_NAME)
  // Why: resolve lazily; the secret store is only set during app startup.
  const cipher = () => options.cipher ?? getSecretStore()
  let cached = ''

  const readSaved = async (): Promise<string> => {
    if (!(await credentialFileExists(path))) {
      return ''
    }
    return cipher()
      .decryptString(decode(await readFile(path)))
      .trim()
  }

  return {
    async load(): Promise<void> {
      await inCredentialFileOrder(path, async () => {
        try {
          cached = await readSaved()
        } catch {
          cached = ''
          throw new Error('TypeSafe key could not be decrypted')
        }
      })
    },
    async save(key: string): Promise<void> {
      const trimmed = key.trim()
      if (!trimmed || /[\r\n]/.test(key)) {
        throw new Error('key must be a single line')
      }
      if (!cipher().isEncryptionAvailable()) {
        throw new Error('TypeSafe key could not be stored securely on this device')
      }
      const envelope = encode(cipher().encryptString(trimmed))
      await inCredentialFileOrder(path, async () => {
        const wrote = await writeCredentialEnvelope(path, envelope)
        if (!wrote) {
          throw new Error('TypeSafe key could not be stored securely on this device')
        }
        cached = trimmed
      })
    },
    async clear(): Promise<void> {
      await inCredentialFileOrder(path, async () => {
        cached = ''
        await rm(path, { force: true })
      })
    },
    peek(): string {
      return cached
    },
    saved(): boolean {
      return cached.trim().length > 0
    }
  }
}
