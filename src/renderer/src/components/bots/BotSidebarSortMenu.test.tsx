// @vitest-environment happy-dom
import { act } from 'react'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest'
import { i18n } from '@/i18n/i18n'
import { TranslationScopeProvider } from '@/i18n/translation-scope-provider'
import { TooltipProvider } from '@/components/ui/tooltip'
import { BotSidebarSortMenu } from './BotSidebarSortMenu'

// A sentinel catalog stands in for the real one, so only the switch is under test, not its copy.
beforeAll(() => {
  i18n.addResourceBundle(
    'zh',
    'translation',
    { bots: { options: { sortCustom: 'switched custom', sortSmart: 'switched smart' } } },
    false,
    true
  )
})

afterAll(() => {
  i18n.removeResourceBundle('zh', 'translation')
})

afterEach(async () => {
  cleanup()
  await i18n.changeLanguage('en')
  vi.unstubAllGlobals()
})

async function openMenu(): Promise<void> {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  render(
    <TranslationScopeProvider>
      <TooltipProvider>
        <BotSidebarSortMenu />
      </TooltipProvider>
    </TranslationScopeProvider>
  )
  await userEvent.click(screen.getByRole('button'))
}

it('the sort choices follow a language switch without remounting', async () => {
  await openMenu()
  expect(screen.getByText('Custom')).toBeTruthy()

  await act(async () => {
    await i18n.changeLanguage('zh')
  })

  expect(screen.getByText('switched custom')).toBeTruthy()
  expect(screen.getByText('switched smart')).toBeTruthy()
  expect(screen.queryByText('Custom')).toBeNull()
})
