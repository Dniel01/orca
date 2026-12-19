/** Generic settings saves must not turn Freefall on or accept recipients. The service writes this key. */
export function omitFreefallSetting<T>(value: T): T {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return value
  }
  if (!Object.hasOwn(value, 'freefall')) {
    return value
  }
  const copy: Record<string, unknown> = { ...(value as Record<string, unknown>) }
  delete copy.freefall
  return copy as T
}
