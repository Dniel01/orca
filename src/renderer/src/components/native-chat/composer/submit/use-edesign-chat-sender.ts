import { useEffect } from 'react'
import { registerEdesignChatSender } from '@/components/editor/edesign/edesign-chat-notes'
import type { NativeChatStructuredComposerTransport } from './native-chat-structured-composer-transport'

/** Canvas comments send through the open chat without clearing the composer draft. */
export function useEdesignChatSender(
  transport: NativeChatStructuredComposerTransport | undefined
): void {
  useEffect(() => {
    if (!transport) {
      return
    }
    return registerEdesignChatSender(async (text) => {
      try {
        const admission = transport.send(text, [])
        const result = admission instanceof Promise ? await admission : admission
        return result === true || result === 'queued'
      } catch {
        return false
      }
    })
  }, [transport])
}
