import { z } from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'
import { GUIDE_MAX_STEPS, GUIDE_MAX_TARGET, GUIDE_MAX_TEXT } from '../../guide/guide-contract'

const GuideStepSchema = z.object({
  target: z.string().trim().min(1).max(GUIDE_MAX_TARGET),
  title: z.string().trim().max(GUIDE_MAX_TEXT).optional(),
  text: z.string().trim().max(GUIDE_MAX_TEXT).optional()
})

export const GuideStepsParams = lazyZodSchema(() =>
  z.object({
    steps: z.array(GuideStepSchema).min(1).max(GUIDE_MAX_STEPS),
    numbering: z
      .object({ step: z.number().int().min(1).max(99), of: z.number().int().min(1).max(99) })
      .optional()
  })
)

export const GuideListParams = lazyZodSchema(() =>
  z.object({
    filter: z.string().trim().max(GUIDE_MAX_TARGET).optional(),
    limit: z.number().int().min(1).max(500).optional()
  })
)
