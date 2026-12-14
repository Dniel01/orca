import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown, X } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import { isImeOwnedKeyboardEvent } from '@/lib/text-input/ime/ime-composition-keyboard-event'
import { cn } from '@/lib/class-names'
import { ARTIFACT_KINDS, type ArtifactKind } from './artifact-index'
import { KIND_DOT, kindLabel } from './ArtifactTree'

const CREATABLE = ARTIFACT_KINDS.filter((kind) => kind !== 'mockup' && kind !== 'animated')

export function ArtifactCreateForm({
  parentTitle,
  onCreate,
  onCancel
}: {
  parentTitle: string | null
  onCreate: (title: string, kind: ArtifactKind) => void
  onCancel: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const [title, setTitle] = useState('')
  const [kind, setKind] = useState<ArtifactKind>('plan')
  const field = useRef<HTMLInputElement | null>(null)
  useEffect(() => field.current?.focus(), [])
  const create = (): void => {
    if (title.trim()) {
      onCreate(title.trim(), kind)
    }
  }
  return (
    <div className="mx-2 my-1 rounded-md border border-border bg-background p-2">
      {parentTitle ? (
        <p className="mb-1 truncate text-2xs text-muted-foreground">
          {t('artifacts.inside', 'Inside {{name}}', { name: parentTitle })}
        </p>
      ) : null}
      <input
        ref={field}
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        onKeyDown={(event) => {
          if (isImeOwnedKeyboardEvent(event)) {
            return
          }
          if (event.key === 'Enter') {
            create()
          } else if (event.key === 'Escape') {
            onCancel()
          }
        }}
        placeholder={t('artifacts.newTitle', 'Name')}
        className="w-full bg-transparent text-xs outline-none placeholder:text-muted-foreground"
      />
      <div className="mt-1.5 flex items-center gap-1">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="flex h-6 items-center gap-1.5 rounded-md border border-border px-1.5 text-2xs text-muted-foreground hover:text-foreground"
            >
              <span className={cn('size-1.5 rounded-full', KIND_DOT[kind])} />
              {kindLabel(kind, t)}
              <ChevronDown className="size-3" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="min-w-36">
            {CREATABLE.map((option) => (
              <DropdownMenuItem key={option} onSelect={() => setKind(option)}>
                <span className={cn('size-1.5 rounded-full', KIND_DOT[option])} />
                {kindLabel(option, t)}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <span className="flex-1" />
        <button
          type="button"
          aria-label={t('artifacts.cancel', 'Cancel')}
          onClick={onCancel}
          className="flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          <X className="size-3.5" />
        </button>
        <button
          type="button"
          aria-label={t('artifacts.create', 'Create')}
          disabled={!title.trim()}
          onClick={create}
          className="flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-40"
        >
          <Check className="size-3.5" />
        </button>
      </div>
    </div>
  )
}
