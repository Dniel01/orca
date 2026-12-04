import { NodeViewWrapper, type NodeViewProps } from '@tiptap/react'
import { MessageSquare } from 'lucide-react'
import { NativeChatPromptPill } from '@/components/native-chat/composer/editor/NativeChatPromptPill'
import { getEdesignChatNotes } from './edesign-chat-notes'

/** The comment as a character inside the draft. Right-click sends only this one. */
export function EdesignCommentPill({ node, selected }: NodeViewProps): React.JSX.Element {
  const id = String(node.attrs.id)
  const note = getEdesignChatNotes().find((item) => item.id === id)
  const names = note?.nodes.map((item) => item.name).join(', ') ?? id
  return (
    <NodeViewWrapper as="span" className="inline" contentEditable={false} data-edesign-comment={id}>
      <NativeChatPromptPill
        icon={MessageSquare}
        label={names}
        detail={note?.text}
        selected={selected}
        muted={!note}
      />
    </NodeViewWrapper>
  )
}
