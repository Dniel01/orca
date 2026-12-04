import { useEffect, useMemo, useState } from 'react'
import { ChevronRight, Library } from 'lucide-react'
import { useAppStore } from '@/store/index'
import { useTranslate } from '@/i18n/use-translate'
import { useBotForWorkspace } from '@/components/bots/bot-workspace'
import { cn } from '@/lib/class-names'
import { folderWorkspaceKey } from '../../../../../shared/workspace/identity/workspace-scope'
import { artifactBelongsToBot, nestArtifacts, type ArtifactKind } from './artifact-index'
import {
  loadWorkspaceArtifacts,
  type ArtifactRecord,
  type ArtifactSource
} from './load-workspace-artifacts'

const NO_SOURCES: readonly ArtifactSource[] = []

const KIND_DOT: Record<ArtifactKind, string> = {
  plan: 'bg-sky-500',
  ticket: 'bg-orange-500',
  group: 'bg-violet-500',
  review: 'bg-rose-500',
  mockup: 'bg-emerald-500',
  animated: 'bg-amber-500',
  file: 'bg-muted-foreground'
}

function kindLabel(kind: ArtifactKind, t: ReturnType<typeof useTranslate>): string {
  switch (kind) {
    case 'plan':
      return t('artifacts.kind.plan', 'Plan')
    case 'ticket':
      return t('artifacts.kind.ticket', 'Ticket')
    case 'group':
      return t('artifacts.kind.group', 'Group')
    case 'review':
      return t('artifacts.kind.review', 'Review')
    case 'mockup':
      return t('artifacts.kind.mockup', 'Mockup')
    case 'animated':
      return t('artifacts.kind.animated', 'Animated')
    case 'file':
      return t('artifacts.kind.file', 'File')
  }
}

function ArtifactBranch({
  node,
  depth,
  t
}: {
  node: ReturnType<typeof nestArtifacts<ArtifactRecord>>[number]
  depth: number
  t: ReturnType<typeof useTranslate>
}): React.JSX.Element {
  const [open, setOpen] = useState(node.children.length > 0)
  const hasChildren = node.children.length > 0
  return (
    <li>
      <div className="flex items-start" style={{ paddingLeft: 8 + depth * 12 }}>
        {hasChildren ? (
          <button
            type="button"
            className="mt-1.5 flex size-4 shrink-0 items-center justify-center text-muted-foreground"
            aria-expanded={open}
            aria-label={node.item.title}
            onClick={() => setOpen((value) => !value)}
          >
            <ChevronRight className={cn('size-3 transition-transform', open && 'rotate-90')} />
          </button>
        ) : (
          <span className="w-4 shrink-0" />
        )}
        <button
          type="button"
          className="flex min-w-0 flex-1 items-start gap-2 py-1.5 pr-3 text-left hover:bg-sidebar-accent"
          onClick={() => openArtifact(node.item)}
        >
          <span
            aria-hidden="true"
            className={cn('mt-1.5 size-1.5 shrink-0 rounded-full', KIND_DOT[node.item.kind])}
          />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-xs text-foreground">{node.item.title}</span>
            <span className="block truncate text-2xs text-muted-foreground">
              {kindLabel(node.item.kind, t)}
            </span>
          </span>
        </button>
      </div>
      {open && hasChildren ? (
        <ul>
          {node.children.map((child) => (
            <ArtifactBranch key={child.item.id} node={child} depth={depth + 1} t={t} />
          ))}
        </ul>
      ) : null}
    </li>
  )
}

function openArtifact(artifact: ArtifactRecord): void {
  useAppStore.getState().openFile(
    {
      filePath: artifact.indexPath,
      relativePath: artifact.relativePath,
      worktreeId: artifact.worktreeId,
      language: 'markdown',
      mode: 'edit'
    },
    { preview: true }
  )
}

export default function ArtifactsPanel(): React.JSX.Element {
  const t = useTranslate()
  const [artifacts, setArtifacts] = useState<ArtifactRecord[]>([])
  const [loading, setLoading] = useState(false)
  const activeWorkspaceKey = useAppStore((state) => state.activeWorkspaceKey)
  const bot = useBotForWorkspace(activeWorkspaceKey)
  const folderWorkspaces = useAppStore((state) => state.folderWorkspaces)
  const worktreesByRepo = useAppStore((state) => state.worktreesByRepo)
  const repos = useAppStore((state) => state.repos)
  const sources = useMemo((): readonly ArtifactSource[] => {
    if (!bot) {
      return NO_SOURCES
    }
    const home = folderWorkspaces.find((workspace) => workspace.id === bot.folderWorkspaceId)
    const repoById = new Map(repos.map((repo) => [repo.id, repo]))
    const rows: ArtifactSource[] = []
    const seenPaths = new Set<string>()
    if (home?.folderPath) {
      seenPaths.add(home.folderPath)
      rows.push({
        worktreeId: folderWorkspaceKey(home.id),
        projectName: bot.name,
        rootPath: home.folderPath,
        fromBotHome: true,
        ...(home.connectionId ? { connectionId: home.connectionId } : {})
      })
    }
    for (const [repoId, worktrees] of Object.entries(worktreesByRepo)) {
      const repo = repoById.get(repoId)
      for (const worktree of worktrees) {
        if (!worktree.path || seenPaths.has(worktree.path)) {
          continue
        }
        seenPaths.add(worktree.path)
        rows.push({
          worktreeId: worktree.id,
          projectName: repo?.displayName || worktree.displayName,
          rootPath: worktree.path,
          ...(repo?.connectionId ? { connectionId: repo.connectionId } : {})
        })
      }
    }
    return rows
  }, [bot, folderWorkspaces, repos, worktreesByRepo])

  useEffect(() => {
    if (!bot) {
      setArtifacts([])
      setLoading(false)
      return
    }
    let cancelled = false
    setLoading(true)
    void loadWorkspaceArtifacts(sources).then((loaded) => {
      if (!cancelled) {
        setArtifacts(loaded.filter((artifact) => artifactBelongsToBot(artifact, bot)))
        setLoading(false)
      }
    })
    return () => {
      cancelled = true
    }
  }, [bot, sources])

  const groups = useMemo(() => {
    const byProject = new Map<string, ArtifactRecord[]>()
    for (const artifact of artifacts) {
      const rows = byProject.get(artifact.projectName) ?? []
      rows.push(artifact)
      byProject.set(artifact.projectName, rows)
    }
    return [...byProject.entries()]
  }, [artifacts])

  return (
    <div className="flex min-h-0 flex-1 flex-col" data-artifacts-panel="">
      {bot ? <p className="px-3 pt-2 pb-1 text-xs text-muted-foreground">{bot.name}</p> : null}
      <div className="min-h-0 flex-1 overflow-auto scrollbar-sleek">
        {loading ? (
          <p className="px-3 py-3 text-xs text-muted-foreground">
            {t('artifacts.loading', 'Loading')}
          </p>
        ) : artifacts.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center px-4 text-center text-muted-foreground">
            <Library className="mb-3 size-7 opacity-50" />
            <p className="text-sm font-medium">
              {bot
                ? t('artifacts.emptyBot', 'This bot has no artifacts.')
                : t('artifacts.noBot', 'Select a bot to see its artifacts.')}
            </p>
          </div>
        ) : (
          groups.map(([projectName, rows]) => (
            <section key={projectName}>
              {groups.length > 1 ? (
                <h2 className="px-3 pt-3 pb-1 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {projectName}
                </h2>
              ) : null}
              <ul>
                {nestArtifacts(rows).map((node) => (
                  <ArtifactBranch key={node.item.id} node={node} depth={0} t={t} />
                ))}
              </ul>
            </section>
          ))
        )}
      </div>
    </div>
  )
}
