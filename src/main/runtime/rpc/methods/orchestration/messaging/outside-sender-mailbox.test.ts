import { afterEach, expect, it } from 'vitest'
import { createOrchestrationRpcHarness } from '../rpc-test-harness'

const harness = createOrchestrationRpcHarness()
afterEach(() => harness.cleanup())

it('keeps replies to an agent outside Corner until it checks, once', async () => {
  const { db, ctx } = harness.setup(false)
  const check = () => harness.call('orchestration.check', { terminal: 'outside:grok' }, ctx)
  expect(await check()).toMatchObject({ count: 0 })
  const asked = db.insertMessage({ from: 'outside:grok', to: 'term_bot', subject: 'Build it' })
  await harness.call('orchestration.reply', { id: asked.id, from: 'term_bot', body: 'Done' }, ctx)
  expect(await check()).toMatchObject({ count: 1, messages: [{ body: 'Done' }] })
  expect(await check()).toMatchObject({ count: 0 })
  await expect(
    harness.call('orchestration.check', { terminal: 'made-up' }, ctx)
  ).rejects.toMatchObject({
    code: 'stable_pane_required'
  })
})
