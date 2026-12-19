const RETRY_DELAYS_MS = [1000, 5000, 30000]

export function freefallRetryDelay(failures: number): number | null {
  if (failures >= RETRY_DELAYS_MS.length) {
    return null
  }
  return RETRY_DELAYS_MS[failures] ?? RETRY_DELAYS_MS.at(-1) ?? 30000
}
