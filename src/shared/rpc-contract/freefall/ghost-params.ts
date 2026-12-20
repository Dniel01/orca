import * as z from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'

export const GhostAskParams = lazyZodSchema(() =>
  z.object({
    text: z.string(),
    caller: z.enum(['claude', 'grok'])
  })
)

export const GhostEncargarParams = lazyZodSchema(() =>
  z.object({
    text: z.string(),
    caller: z.enum(['claude', 'grok'])
  })
)

export const GhostOrderParams = lazyZodSchema(() =>
  z.object({
    id: z.string().optional()
  })
)
