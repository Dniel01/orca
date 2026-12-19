import { spawnSync } from 'node:child_process'
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import path from 'node:path'

const repoRoot = path.resolve(import.meta.dirname, '../../../..')
const packagePath = path.join(repoRoot, 'native', 'freefall', 'app')
const executableName = 'Corner Freefall'
const appPath = path.join(packagePath, 'build', `${executableName}.app`)
const plistSource = path.join(packagePath, 'Resources', 'Corner-Freefall-Info.plist')
const entitlementsPath = path.join(packagePath, 'Resources', 'Freefall.entitlements')
const iconSource = path.join(repoRoot, 'resources', 'build', 'icon.icns')
const licenseSource = path.join(repoRoot, 'native', 'freefall', 'LICENSE')
const modelPicksSource = path.join(
  repoRoot,
  'native',
  'freefall',
  'src',
  'freefall',
  'model_picks.json'
)
const brainScript = path.join(repoRoot, 'native', 'freefall', 'scripts', 'dmg_brain.py')
const brainCache = path.join(packagePath, '.build', 'brain-cache')
const brainSignWork = path.join(packagePath, '.build', 'brain-sign')

const args = process.argv.slice(2)
const withBrain = args.includes('--with-brain')
const unknown = args.filter((arg) => arg !== '--with-brain')

if (process.platform !== 'darwin') {
  process.exit(0)
}

if (unknown.length > 0) {
  console.error(`Unknown argument: ${unknown.join(' ')}`)
  process.exit(1)
}

if (process.arch !== 'arm64') {
  console.error(`Freefall builds for arm64 only. This Mac is ${process.arch}.`)
  process.exit(1)
}

const signingIdentity = resolveSigningIdentity()
const plist = readRequired(plistSource)
assertExecutableName(plist)
buildArm64()
assembleApp(plist)
if (withBrain) {
  stageAndSignBrain()
}
signApp(signingIdentity, appPath)

function readRequired(filePath) {
  if (!existsSync(filePath)) {
    console.error(`Missing ${path.relative(repoRoot, filePath)}`)
    process.exit(1)
  }
  return readFileSync(filePath, 'utf8')
}

function assertExecutableName(plistText) {
  const executable = plistText
    .match(/<key>CFBundleExecutable<\/key>\s*<string>([^<]*)<\/string>/)?.[1]
    ?.trim()
  if (executable !== executableName) {
    console.error(`CFBundleExecutable is "${executable ?? ''}", expected "${executableName}".`)
    process.exit(1)
  }
}

function buildArm64() {
  const swiftArgs = [
    'build',
    '-c',
    'release',
    '--build-system',
    'native',
    '--arch',
    'arm64',
    '--package-path',
    packagePath,
    '--product',
    'FreefallApp'
  ]
  run('swift', swiftArgs)
}

function binaryPath() {
  const binDir = runCapture('swift', [
    'build',
    '-c',
    'release',
    '--build-system',
    'native',
    '--arch',
    'arm64',
    '--package-path',
    packagePath,
    '--product',
    'FreefallApp',
    '--show-bin-path'
  ])
  const built = path.join(binDir, 'FreefallApp')
  if (!existsSync(built)) {
    console.error(`Swift did not produce FreefallApp at ${built}`)
    process.exit(1)
  }
  return built
}

function assembleApp(plistText) {
  const executablePath = path.join(appPath, 'Contents', 'MacOS', executableName)
  const resourcesPath = path.join(appPath, 'Contents', 'Resources')
  rmSync(appPath, { recursive: true, force: true })
  mkdirSync(path.dirname(executablePath), { recursive: true })
  mkdirSync(resourcesPath, { recursive: true })
  copyFileSync(binaryPath(), executablePath)
  chmodSync(executablePath, 0o755)
  copyFileSync(plistSource, path.join(appPath, 'Contents', 'Info.plist'))
  if (!existsSync(iconSource)) {
    console.error('Missing resources/build/icon.icns')
    process.exit(1)
  }
  copyFileSync(iconSource, path.join(resourcesPath, iconFileName(plistText)))
  if (!existsSync(licenseSource)) {
    console.error('Missing native/freefall/LICENSE')
    process.exit(1)
  }
  copyFileSync(licenseSource, path.join(resourcesPath, 'LICENSE'))
  if (!existsSync(modelPicksSource)) {
    console.error('Missing native/freefall/src/freefall/model_picks.json')
    process.exit(1)
  }
  copyFileSync(modelPicksSource, path.join(resourcesPath, 'model_picks.json'))
  writeFileSync(path.join(appPath, 'Contents', 'PkgInfo'), 'APPL????')
}

function iconFileName(plistText) {
  const named = plistText
    .match(/<key>CFBundleIconFile<\/key>\s*<string>([^<]*)<\/string>/)?.[1]
    ?.trim()
  if (!named) {
    return 'icon.icns'
  }
  return named.endsWith('.icns') ? named : `${named}.icns`
}

function stageAndSignBrain() {
  if (!existsSync(brainScript)) {
    console.error('Missing native/freefall/scripts/dmg_brain.py')
    process.exit(1)
  }
  mkdirSync(brainCache, { recursive: true })
  mkdirSync(brainSignWork, { recursive: true })
  run('python3', [brainScript, 'stage', '--app', appPath, '--cache', brainCache])
  // An empty identity is ad-hoc. "-" would ask for a timestamp and a dash signature.
  const identity = signingIdentity === '-' ? '' : signingIdentity
  run('python3', [
    brainScript,
    'sign',
    '--app',
    appPath,
    '--identity',
    identity,
    '--work',
    brainSignWork
  ])
}

function signApp(identity, targetPath) {
  if (!existsSync(entitlementsPath)) {
    console.error('Missing native/freefall/app/Resources/Freefall.entitlements')
    process.exit(1)
  }
  // No --deep: a deep re-sign would replace the brain signatures staged above.
  const codesign = ['--force', '--options', 'runtime', '--sign', identity]
  if (identity !== '-') {
    codesign.push('--timestamp')
  }
  codesign.push('--entitlements', entitlementsPath, targetPath)
  run('codesign', codesign)
}

function resolveSigningIdentity() {
  const explicitIdentity = process.env.ORCA_COMPUTER_MACOS_SIGN_IDENTITY ?? process.env.CSC_NAME
  if (explicitIdentity) {
    return explicitIdentity
  }
  const identities = spawnSync('security', ['find-identity', '-v', '-p', 'codesigning'], {
    encoding: 'utf8'
  })
  if (identities.status !== 0 || !identities.stdout) {
    return '-'
  }
  const developmentMatch = identities.stdout.match(/"([^"]*Apple Development:[^"]+)"/)
  if (process.env.ORCA_MAC_RELEASE !== '1' && developmentMatch) {
    return developmentMatch[1]
  }
  const releaseMatch =
    identities.stdout.match(/"([^"]*Developer ID Application:[^"]+)"/) ??
    identities.stdout.match(/"([^"]*Apple Distribution:[^"]+)"/)
  return releaseMatch?.[1] ?? developmentMatch?.[1] ?? '-'
}

function run(command, commandArgs) {
  const result = spawnSync(command, commandArgs, { stdio: 'inherit' })
  if (result.error) {
    console.error(result.error.message)
    process.exit(1)
  }
  if (result.signal) {
    process.kill(process.pid, result.signal)
  }
  if (result.status !== 0) {
    process.exit(result.status ?? 1)
  }
}

function runCapture(command, commandArgs) {
  const result = spawnSync(command, commandArgs, { encoding: 'utf8' })
  if (result.error) {
    console.error(result.error.message)
    process.exit(1)
  }
  if (result.signal) {
    process.kill(process.pid, result.signal)
  }
  if (result.status !== 0) {
    process.stderr.write(result.stderr ?? '')
    process.exit(result.status ?? 1)
  }
  const printed = (result.stdout ?? '')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
  const last = printed.at(-1)
  if (!last) {
    console.error(`${command} ${commandArgs.join(' ')} printed no path`)
    process.exit(1)
  }
  return last
}
