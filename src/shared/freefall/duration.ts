export function formatFreefallSeconds(ms: number | null, locale: string): string {
  if (ms === null) {
    return '—'
  }
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1
  }).format(ms / 1000)
}
