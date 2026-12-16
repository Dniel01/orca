import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { collectReplies, recentReplies } from './reply-mailbox.mts'
import { listJobs } from './sent-jobs.mts'
import { toolFailure, toolText } from './tool-response.mts'

export const WAIT_NEXT =
  'Corner will reply when this finishes, stops or needs something. Call wait_for_replies, and call it again while it comes back empty; don’t tell the owner it is done, or drop it, before the reply arrives.'

export function registerReplyTools(server: McpServer): void {
  server.registerTool(
    'wait_for_replies',
    {
      description:
        'Wait for what the bots and agents you gave work to report back: they finished, stopped, failed or need something. Returns as soon as one arrives. Empty means they are still working: call it again. Call it after every message_bot, start_work or message_agent.',
      inputSchema: {
        timeoutSeconds: z
          .number()
          .int()
          .min(0)
          .max(90)
          .optional()
          .describe('How long to wait. Default 50; 0 only looks.'),
        again: z
          .boolean()
          .optional()
          .describe('True shows the last 10 replies once more, already read ones too.'),
        peek: z.boolean().optional().describe('True leaves the replies unread.')
      }
    },
    async ({ timeoutSeconds, again, peek }) => {
      try {
        const replies = again
          ? await recentReplies()
          : await collectReplies((timeoutSeconds ?? 50) * 1000, peek)
        const answered = new Set(
          [...replies, ...(await recentReplies())].flatMap((reply) => reply.job ?? [])
        )
        const unanswered = (await listJobs()).filter(
          (job) => !answered.has(job.id) && job.told !== 'done'
        )
        return toolText({
          replies,
          noReplyYet: unanswered.slice(0, 10).map(({ id, to, subject, sentAt }) => ({
            job: id,
            to,
            subject,
            sentAt: new Date(sentAt).toISOString()
          })),
          ...(replies.length === 0 && unanswered.length > 0
            ? { next: 'Still working. Call wait_for_replies again.' }
            : {})
        })
      } catch (error) {
        return toolFailure(
          String(error).includes('stable_pane_required')
            ? new Error(
                'The installed Corner can’t keep replies for you yet. It needs the Corner update.'
              )
            : error
        )
      }
    }
  )
}
