import * as z from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'

export const GhostAskParams = lazyZodSchema(() =>
  z.object({
    text: z.string(),
    caller: z.enum(['claude', 'grok'])
  })
)
