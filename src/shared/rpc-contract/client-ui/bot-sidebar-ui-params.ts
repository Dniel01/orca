import * as z from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'

/** Sort and which rows the Bots section shows. */
export const BotSidebarViewField = lazyZodSchema(() =>
  z
    .object({
      sortBy: z.enum(['manual', 'smart', 'recent', 'name']),
      hidePausedBots: z.boolean(),
      hideSleepingWorkers: z.boolean(),
      showHiddenBots: z.boolean().optional(),
      listBy: z.enum(['bots', 'folders', 'conversations']).optional()
    })
    .optional()
)

/** Classifying folders saved with the rest of this computer's UI state. */
export const BotFoldersField = lazyZodSchema(() =>
  z
    .array(
      z
        .object({
          id: z.string(),
          name: z.string(),
          botIds: z.array(z.string()),
          conversationIds: z.array(z.string())
        })
        .strict()
    )
    .max(40)
    .optional()
)

/** Newest pin first. Each id is `hostId/botId`. */
export const PinnedBotIdsField = lazyZodSchema(() => z.array(z.string()).max(200).optional())
