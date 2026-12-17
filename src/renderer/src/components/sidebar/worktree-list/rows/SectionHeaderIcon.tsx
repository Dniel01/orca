import { RepoIconGlyph } from '@/components/repo/repo-icon'
import { RepoMark } from '@/components/repo/RepoMark'
import { cn } from '@/lib/class-names'
import type { Repo } from '../../../../../../shared/repository/repo-types'
import type { getSidebarHeaderVisual } from './header-visuals'

export function SectionHeaderIcon({
  repo,
  tinted,
  visual
}: {
  repo: Repo | undefined
  /** The project has its own color, which its mark wears. */
  tinted: boolean
  visual: ReturnType<typeof getSidebarHeaderVisual>
}): React.JSX.Element {
  return (
    <div
      className={cn(
        'flex size-4 shrink-0 items-center justify-center rounded-[4px]',
        tinted ? 'text-muted-foreground' : visual.tone
      )}
    >
      {repo && tinted ? (
        // Same resolved mark as the workspace cards, so auto colors and clash boxes match.
        <RepoMark repo={repo} size="md" />
      ) : repo ? (
        <RepoIconGlyph repoIcon={repo.repoIcon} className="size-4" iconClassName="size-3.5" />
      ) : (
        <visual.icon className="size-3" />
      )}
    </div>
  )
}
