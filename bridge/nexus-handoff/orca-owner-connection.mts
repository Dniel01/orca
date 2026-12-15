import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { parsePairingCode } from '../../src/shared/remote-runtime/pairing/pairing.ts'
import { pairedRuntimeConnectionFromOffer } from '../../src/shared/remote-runtime/pairing/paired-runtime-connection.ts'
import { sendRemoteRuntimeRequestOnSocket } from '../../src/shared/remote-runtime/requests/remote-runtime-request-socket.ts'
import type { RuntimeCapability } from '../../src/shared/remote-runtime/protocol/protocol-version.ts'
import type { RuntimeRpcResponse } from '../../src/shared/remote-runtime/rpc/runtime-rpc-envelope.ts'
import type { Bot } from '../../src/shared/bot-types.ts'
import type {
  BotCreateParams,
  BotDeleteParams,
  BotUpdateParams
} from '../../src/shared/rpc-contract/bots-params.ts'
import { orcaCli } from './orca-cli-call.mts'

const PAIR_DIR = path.join(os.homedir(), '.config', 'nexus-grok')
const PAIR_FILE = path.join(PAIR_DIR, 'pair-offer.json')

let cachedConnection: ReturnType<typeof pairedRuntimeConnectionFromOffer> | undefined

async function writePairOffer(envelope: unknown): Promise<void> {
  await fs.mkdir(PAIR_DIR, { recursive: true, mode: 0o700 })
  await fs.writeFile(PAIR_FILE, `${JSON.stringify(envelope, null, 2)}\n`, { mode: 0o600 })
}

async function ensurePairOfferOnDisk(): Promise<void> {
  try {
    await fs.access(PAIR_FILE)
    return
  } catch {
    // Mint a local owner pairing link.
  }
  const envelope = await orcaCli(['pair', '--address', '127.0.0.1'])
  await writePairOffer(envelope)
}

async function ownerConnection() {
  if (cachedConnection) {
    return cachedConnection
  }
  await ensurePairOfferOnDisk()
  const raw = JSON.parse(await fs.readFile(PAIR_FILE, 'utf8')) as {
    result?: { pairingUrl?: string }
  }
  const pairingUrl = raw.result?.pairingUrl
  if (!pairingUrl) {
    throw new Error('pair-offer.json is missing result.pairingUrl; delete it and retry.')
  }
  const offer = parsePairingCode(pairingUrl)
  if (!offer) {
    throw new Error('Stored pairing offer is invalid; delete pair-offer.json and retry.')
  }
  cachedConnection = pairedRuntimeConnectionFromOffer(offer)
  return cachedConnection
}

export async function ownerRpc<TResult>(
  method: string,
  params: unknown,
  timeoutMs = 20_000,
  clientCapabilities: readonly RuntimeCapability[] = []
): Promise<RuntimeRpcResponse<TResult>> {
  const connection = await ownerConnection()
  return sendRemoteRuntimeRequestOnSocket<TResult>(
    connection,
    method,
    params,
    timeoutMs,
    undefined,
    undefined,
    undefined,
    clientCapabilities
  )
}

export async function ownerRpcResult<TResult>(
  method: string,
  params: unknown,
  timeoutMs = 20_000,
  clientCapabilities: readonly RuntimeCapability[] = []
): Promise<TResult> {
  const response = await ownerRpc<TResult>(method, params, timeoutMs, clientCapabilities)
  if (!response.ok) {
    throw new Error(response.error.message || response.error.code)
  }
  return response.result
}

export async function ownerListBots(): Promise<Bot[]> {
  return (await ownerRpcResult<{ bots: Bot[] }>('bots.list', {})).bots
}

export async function resolveBotId(selector: string): Promise<string> {
  return (await resolveBot(selector)).id
}

export async function resolveBot(selector: string): Promise<Bot> {
  const bots = await ownerListBots()
  const normalized = selector.trim()
  const byId = bots.find((bot) => bot.id === normalized)
  if (byId) {
    return byId
  }
  const byName = bots.find((bot) => bot.name.toLowerCase() === normalized.toLowerCase())
  if (byName) {
    return byName
  }
  throw new Error(`Bot not found: ${selector}`)
}

export async function ownerCreateBot(params: BotCreateParams): Promise<Bot> {
  return (await ownerRpcResult<{ bot: Bot }>('bots.create', params)).bot
}

export async function ownerUpdateBot(params: BotUpdateParams): Promise<Bot> {
  return ownerRpcResult<Bot>('bots.update', params)
}

export async function ownerDeleteBot(params: BotDeleteParams): Promise<unknown> {
  return ownerRpcResult('bots.delete', params)
}
