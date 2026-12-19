import { translate } from '@/i18n/i18n'
import { createLocalizedCatalog } from '@/i18n/localized-catalog'
import { translateSearchKeyword } from '../search/settings-search-keywords'

export const FREEFALL_SETTINGS_TARGET_ID = 'freefall-overview'

export const getFreefallPaneSearchEntries = createLocalizedCatalog(() => [
  {
    targetSectionId: FREEFALL_SETTINGS_TARGET_ID,
    title: translate('freefall.search.title', 'Ghost'),
    description: translate('freefall.search.description', 'Talk, and it happens on your screen.'),
    keywords: [
      ...translateSearchKeyword('freefall.search.keyword', 'ghost'),
      ...translateSearchKeyword('freefall.search.screen', 'screen'),
      ...translateSearchKeyword('freefall.search.voice', 'voice')
    ]
  }
])
