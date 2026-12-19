/** A very short value is not a key. Replacing it would eat ordinary log text. */
const MIN_SECRET_LENGTH = 8

export function redactFreefallSecret(secret: string, text: string): string {
  const key = secret.trim()
  if (key.length < MIN_SECRET_LENGTH || !text.includes(key)) {
    return text
  }
  return text.split(key).join('[redacted]')
}
