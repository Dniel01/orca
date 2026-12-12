// Talks to the owner's NeXus mockup service (a Supabase function) that hosts shared mockups and their notes.

export type MaquetaShareLink = { email: string; url?: string; enviado?: boolean; error?: string }

export type MaquetaClientNote = {
  id: string
  texto: string
  ancla: { tipo?: 'cambio' | 'me_gusta'; etiqueta?: string; selector?: string } | null
  autor_email: string | null
  estado: 'abierto' | 'resuelto'
  created_at: string
  version: number | null
}

export function maquetaSharingConfigured(): boolean {
  return NEXUS_MAQUETAS_API.length > 0 && NEXUS_MAQUETAS_CLAVE.length > 0
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${NEXUS_MAQUETAS_API}${path}`, {
    ...init,
    headers: { 'content-type': 'application/json', 'x-nexus-clave': NEXUS_MAQUETAS_CLAVE }
  })
  if (!res.ok) {
    throw new Error(`maquetas ${path}: ${res.status}`)
  }
  return (await res.json()) as T
}

export function shareMaqueta(input: {
  slug: string
  titulo: string
  proyecto: string | null
  html: string
  correos: string[]
  nota: string | null
}): Promise<{ version: number; enlaces: MaquetaShareLink[] }> {
  return call('/compartir', {
    method: 'POST',
    body: JSON.stringify({ ...input, correos: input.correos.map((email) => ({ email })) })
  })
}

export async function maquetaClientNotes(slug: string): Promise<MaquetaClientNote[]> {
  const { notas } = await call<{ notas: MaquetaClientNote[] }>(
    `/notas?slug=${encodeURIComponent(slug)}`
  )
  return notas
}

/** Addresses typed into one field, separated by commas, spaces or new lines. */
export function parseEmailList(text: string): string[] {
  return [
    ...new Set(
      text
        .split(/[\s,;]+/)
        .map((part) => part.trim().toLowerCase())
        .filter((part) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(part))
    )
  ]
}
