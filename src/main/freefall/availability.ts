import type { FreefallAvailability } from '../../shared/freefall/types'

export function darwinMajor(release: string): number {
  const major = Number(release.split('.')[0])
  return Number.isFinite(major) ? major : 0
}

/** macOS 14 (Darwin 23) on Apple silicon. Everywhere else Freefall is simply unavailable. */
export function freefallAvailability(input: {
  platform: string
  arch: string
  darwinRelease: string
  helperFound: boolean
}): FreefallAvailability {
  const supported =
    input.platform === 'darwin' && input.arch === 'arm64' && darwinMajor(input.darwinRelease) >= 23
  if (!supported) {
    return 'unsupported'
  }
  return input.helperFound ? 'available' : 'missing'
}
