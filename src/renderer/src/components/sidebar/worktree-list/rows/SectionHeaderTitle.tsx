import { cn } from '@/lib/class-names'

/** A project's name outweighs the branches under it; the other sections keep compact titles. */
export function SectionHeaderTitle({
  label,
  kind
}: {
  label: string
  kind: 'project' | 'pinned' | 'section'
}): React.JSX.Element {
  return (
    <div
      className={cn(
        'min-w-0 truncate',
        kind === 'project'
          ? 'text-[15px] leading-5 font-bold text-foreground'
          : 'text-[13px] leading-4',
        kind === 'pinned' && 'font-medium text-muted-foreground',
        kind === 'section' && 'font-semibold'
      )}
    >
      {label}
    </div>
  )
}
