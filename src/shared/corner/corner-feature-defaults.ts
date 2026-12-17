// Corner: upstream features that ship here but stay out of sight until the owner asks for them.

/** The app rail and Activity Center stay optional (Settings > Experimental): the sidebar with the leads card,
 *  projects per bot and collapsible branches is Corner's default, and no tour offers to replace it. */
export const CORNER_OFFERS_APP_RAIL = false

/** The Telegram connector is hidden; ORCA_TELEGRAM_CONNECTOR=1 brings it back. */
export const CORNER_SHOWS_TELEGRAM = false
