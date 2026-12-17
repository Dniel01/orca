import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { freefallAvailability } from './availability'
import { resolveFreefallLaunch } from './helper-path'

describe('freefallAvailability', () => {
  it('is available only on macOS 14 or newer with Apple silicon', () => {
    expect(
      freefallAvailability({
        platform: 'darwin',
        arch: 'arm64',
        darwinRelease: '23.0.0',
        helperFound: true
      })
    ).toBe('available')
    expect(
      freefallAvailability({
        platform: 'darwin',
        arch: 'arm64',
        darwinRelease: '22.6.0',
        helperFound: true
      })
    ).toBe('unsupported')
    expect(
      freefallAvailability({
        platform: 'darwin',
        arch: 'x64',
        darwinRelease: '24.0.0',
        helperFound: true
      })
    ).toBe('unsupported')
    expect(
      freefallAvailability({
        platform: 'linux',
        arch: 'arm64',
        darwinRelease: '24.0.0',
        helperFound: true
      })
    ).toBe('unsupported')
    expect(
      freefallAvailability({
        platform: 'darwin',
        arch: 'arm64',
        darwinRelease: '24.1.0',
        helperFound: false
      })
    ).toBe('missing')
  })
})

describe('resolveFreefallLaunch', () => {
  it('points at the packaged helper or the dev build, and nowhere when the file is missing', () => {
    const resourcesPath = '/Apps/Corner/Resources'
    const appPath = '/repo'
    const packaged = resolveFreefallLaunch({
      packaged: true,
      resourcesPath,
      appPath,
      exists: () => true
    })
    expect(packaged).toEqual({
      program: join(resourcesPath, 'Corner Freefall.app', 'Contents', 'MacOS', 'Corner Freefall'),
      args: ['--hosted']
    })
    const dev = resolveFreefallLaunch({
      packaged: false,
      resourcesPath,
      appPath,
      exists: () => true
    })
    expect(dev).toEqual({
      program: join(
        appPath,
        'native',
        'freefall',
        'app',
        'build',
        'Corner Freefall.app',
        'Contents',
        'MacOS',
        'Corner Freefall'
      ),
      args: ['--hosted', '--brain-root', join(appPath, 'native', 'freefall')]
    })
    expect(
      resolveFreefallLaunch({
        packaged: false,
        resourcesPath,
        appPath,
        exists: () => false
      })
    ).toBeNull()
  })
})
