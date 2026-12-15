// Corner is this fork's name. Upstream copy and catalogs keep saying "Orca", so merges stay clean;
// the name is swapped where the interface reads its text.

// Kept (group 1): release numbers and update notices, which are Orca's own; its online services and accounts, and the helper apps macOS lists by name.
// Skipped: paths, hosts and identifiers such as `Orca.app`'s parents, `@orca` or `Orca-main`.
const APP_NAME =
  /(Orca(?= v?\{\{(?:value0|version|v)\}\}| update$| (?:Cloud|Relay|Agents|Computer Use|Menu Bar|[Aa]ccount)\b)|(?:^Actualización de|[Cc]uentas? de|sesión en|[Ss]ign(?:ed)? in to|[Ss]ign(?:ed)? out of) Orca\b)|(?<![\w./@-])Orca(?![\w-])/g

/** Set by electron.vite.config.ts in the desktop app's bundles. */
declare const CORNER_APP_NAME: string | undefined

/** Packaged desktop builds define the name; tests and other bundles keep upstream's text. */
function builtAppName(): string | null {
  return typeof CORNER_APP_NAME === 'string' ? CORNER_APP_NAME : null
}

export function brandText(text: string, appName: string | null = builtAppName()): string {
  if (appName === null || !text.includes('Orca')) {
    return text
  }
  return text.replace(APP_NAME, (match: string, kept?: string) => (kept ? match : appName))
}

/** Brands every text of a catalog; keys stay as they are. */
export function brandCatalog<T>(catalog: T, appName: string | null = builtAppName()): T {
  if (appName === null) {
    return catalog
  }
  const brand = (value: unknown): unknown => {
    if (typeof value === 'string') {
      return brandText(value, appName)
    }
    if (Array.isArray(value)) {
      return value.map(brand)
    }
    if (value !== null && typeof value === 'object') {
      return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, brand(child)]))
    }
    return value
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- Why: the walk keeps the shape.
  return brand(catalog) as T
}
