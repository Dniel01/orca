// NeXus canvas: the hand-edit panel for the picked element, drawn after the owner's reference: a
// filter, then each property with its on/off box, its value and its quick values.
import { useEffect, useState } from 'react'
import { ArrowLeft, ChevronDown, Pin, PinOff, Search } from 'lucide-react'
import { Checkbox } from '@/components/ui/checkbox'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import { isImeOwnedKeyboardEvent } from '@/lib/text-input/ime/ime-composition-keyboard-event'
import { cn } from '@/lib/class-names'
import {
  LIENZO_PROPERTY_GROUPS,
  lienzoColorHex,
  lienzoColorIsClear,
  lienzoDisplayValue,
  type LienzoProperty
} from './lienzo-properties'
import { LienzoIconAction as IconAction } from './LienzoIconAction'

export type LienzoSelection = {
  id: number
  parentId: number | null
  label: string
  text: string | null
  values: Record<string, string>
  inline: Record<string, string>
}

function PropertyRow({
  property,
  value,
  on,
  onChange
}: {
  property: LienzoProperty
  value: string
  on: boolean
  onChange: (value: string | null) => void
}): React.JSX.Element {
  const shown = lienzoDisplayValue(property, value)
  const [draft, setDraft] = useState(shown)
  useEffect(() => setDraft(shown), [shown])
  const hex = property.kind === 'color' ? lienzoColorHex(value) : null
  const commit = (): void => {
    const next = draft.trim()
    if (next && next !== shown) {
      onChange(next)
    }
  }
  return (
    <div className="flex h-9 items-center gap-2.5" data-lienzo-property={property.name}>
      <Checkbox
        checked={on}
        aria-label={property.name}
        onCheckedChange={(checked) => onChange(checked === true ? value || 'initial' : null)}
      />
      <span
        className={cn(
          'w-28 shrink-0 truncate text-[13px]',
          on ? 'text-foreground' : 'text-muted-foreground'
        )}
      >
        {property.name}
      </span>
      <div className="flex h-7 min-w-0 flex-1 items-center gap-1.5 rounded-md border border-border bg-background px-1.5">
        {property.kind === 'color' ? (
          <label
            className={cn(
              'relative size-4 shrink-0 cursor-pointer overflow-hidden rounded-[3px] border border-border',
              lienzoColorIsClear(value) &&
                'bg-[repeating-conic-gradient(#888_0_25%,#ddd_0_50%)] bg-[length:6px_6px]'
            )}
            style={lienzoColorIsClear(value) ? undefined : { backgroundColor: value }}
          >
            <input
              type="color"
              className="absolute inset-0 cursor-pointer opacity-0"
              value={hex ?? '#000000'}
              onChange={(event) => onChange(event.target.value)}
            />
          </label>
        ) : null}
        <input
          value={draft}
          spellCheck={false}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !isImeOwnedKeyboardEvent(event)) {
              commit()
            }
            if (event.key === 'Escape') {
              setDraft(shown)
            }
          }}
          className="min-w-0 flex-1 bg-transparent text-right font-mono text-xs text-foreground outline-none"
        />
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={property.name}
            className="flex size-5 shrink-0 items-center justify-center rounded text-muted-foreground hover:text-foreground"
          >
            <ChevronDown className="size-3.5" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-36">
          {property.presets.map((preset) => (
            <DropdownMenuItem key={preset} onSelect={() => onChange(preset)}>
              <span className="font-mono text-xs">{preset}</span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

export function LienzoPropertiesPanel({
  selection,
  pinned,
  onTogglePin,
  onSelectParent,
  onChange
}: {
  selection: LienzoSelection
  pinned: boolean
  onTogglePin: () => void
  onSelectParent: () => void
  onChange: (property: string, value: string | null) => void
}): React.JSX.Element {
  const t = useTranslate()
  const [filter, setFilter] = useState('')
  const needle = filter.trim().toLowerCase()
  const groups = LIENZO_PROPERTY_GROUPS.map((group) =>
    group.filter((property) => !needle || property.name.includes(needle))
  ).filter((group) => group.length > 0)
  return (
    <div className="flex h-full min-h-0 flex-col bg-card" data-lienzo-panel="">
      <div className="flex items-center justify-between px-3 pt-3 pb-2">
        <IconAction
          label={t('lienzo.parent', 'Parent element')}
          onClick={onSelectParent}
          disabled={selection.parentId === null}
        >
          <ArrowLeft className="size-4" />
        </IconAction>
        <span className="min-w-0 flex-1 truncate px-2 text-center font-mono text-xs text-muted-foreground">
          {selection.label}
        </span>
        <IconAction
          label={pinned ? t('lienzo.unpin', 'Float the panel') : t('lienzo.pin', 'Dock the panel')}
          onClick={onTogglePin}
        >
          {pinned ? <PinOff className="size-4" /> : <Pin className="size-4" />}
        </IconAction>
      </div>
      <div className="px-3 pb-2">
        <div className="flex h-8 items-center gap-2 rounded-md border border-border bg-background px-2">
          <Search className="size-3.5 shrink-0 text-muted-foreground" />
          <input
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            placeholder={t('lienzo.filter', 'Filter properties')}
            className="min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-muted-foreground"
          />
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-auto px-3 pb-3 scrollbar-sleek">
        {groups.map((group, index) => (
          <div
            key={group[0]?.name ?? index}
            className={cn('py-1.5', index > 0 && 'border-t border-border')}
          >
            {group.map((property) => (
              <PropertyRow
                key={property.name}
                property={property}
                value={selection.inline[property.name] ?? selection.values[property.name] ?? ''}
                on={selection.inline[property.name] !== undefined}
                onChange={(value) => onChange(property.name, value)}
              />
            ))}
          </div>
        ))}
        {selection.text !== null ? (
          <p className="border-t border-border pt-2 text-2xs text-muted-foreground">
            {t('lienzo.textHint', 'Double-click the text on the canvas to change it.')}
          </p>
        ) : null}
      </div>
    </div>
  )
}
