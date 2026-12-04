type HtmlMockupPickerSnapshot = {
  picking: boolean
  mounted: number
}

const EMPTY: HtmlMockupPickerSnapshot = { picking: false, mounted: 0 }

let picking = false
let mounted = 0
let snapshot: HtmlMockupPickerSnapshot = EMPTY
const listeners = new Set<() => void>()

function publish(): void {
  snapshot = { picking, mounted }
  for (const listener of listeners) {
    listener()
  }
}

export function subscribeHtmlMockupPicker(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function getHtmlMockupPickerSnapshot(): HtmlMockupPickerSnapshot {
  return snapshot
}

export function retainHtmlMockupPicker(): () => void {
  mounted += 1
  publish()
  return () => {
    mounted = Math.max(0, mounted - 1)
    if (mounted === 0) {
      picking = false
    }
    publish()
  }
}

export function toggleHtmlMockupPicking(): void {
  if (mounted === 0) {
    return
  }
  picking = !picking
  publish()
}
