import { join } from 'node:path'

export type FreefallLaunch = {
  program: string
  args: string[]
}

export function resolveFreefallLaunch(input: {
  packaged: boolean
  resourcesPath: string
  appPath: string
  exists: (path: string) => boolean
}): FreefallLaunch | null {
  if (input.packaged) {
    const program = join(
      input.resourcesPath,
      'Corner Freefall.app',
      'Contents',
      'MacOS',
      'Corner Freefall'
    )
    return input.exists(program) ? { program, args: ['--hosted'] } : null
  }
  const program = join(
    input.appPath,
    'native',
    'freefall',
    'app',
    'build',
    'Corner Freefall.app',
    'Contents',
    'MacOS',
    'Corner Freefall'
  )
  if (!input.exists(program)) {
    return null
  }
  return {
    program,
    args: ['--hosted', '--brain-root', join(input.appPath, 'native', 'freefall')]
  }
}
