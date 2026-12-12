// NeXus mockups live at <workspace>/.artefactos/<slug>/index.html, earlier revisions beside it as v<n>.html.
const MAQUETA_FILE = /[\\/]\.artefactos[\\/]([^\\/]+)[\\/](index|v(\d+))\.html?$/i

export type MaquetaFile = {
  slug: string
  folder: string
  /** null for the current index.html, else the revision number. */
  version: number | null
}

export function parseMaquetaPath(filePath: string): MaquetaFile | null {
  const match = MAQUETA_FILE.exec(filePath)
  if (!match) {
    return null
  }
  return {
    slug: match[1],
    folder: filePath.slice(0, Math.max(filePath.lastIndexOf('/'), filePath.lastIndexOf('\\'))),
    version: match[3] ? Number(match[3]) : null
  }
}

export function isMaquetaFilePath(filePath: string): boolean {
  return MAQUETA_FILE.test(filePath)
}

/** Revision files in a mockup folder, newest first. */
export function maquetaVersionNumbers(names: readonly string[]): number[] {
  return names
    .flatMap((name) => {
      const match = /^v(\d+)\.html?$/i.exec(name)
      return match ? [Number(match[1])] : []
    })
    .sort((a, b) => b - a)
}
