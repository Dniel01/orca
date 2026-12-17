// NeXus artifacts: the project's documents, decisions, tickets and mockups as one tree. With a bot
// selected it shows that bot's artifacts across its projects; otherwise the open project's.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Library, Plus, RotateCw, Search } from 'lucide-react'
import { toast } from 'sonner'
import { useAppStore } from '@/store/index'
import { useTranslate } from '@/i18n/use-translate'
import { useBotForWorkspace } from '@/components/bots/bot-workspace'
import { cn } from '@/lib/class-names'
import { getConnectionId } from '@/lib/workspace/ownership/connection-context'
import { LienzoIconAction } from '@/components/editor/lienzo/LienzoIconAction'
import { folderWorkspaceKey } from '../../../../../shared/workspace/identity/workspace-scope'
import { artifactBelongsToBot, nestArtifacts, type ArtifactKind } from './artifact-index'
import { createArtifact, moveArtifact } from './artifact-actions'
import { dockedArtifactOf } from '@/store/slices/editor/docking/artifact-dock'
import { DockedArtifactEditor } from './DockedArtifactEditor'
import { ArtifactCreateForm } from './ArtifactCreateForm'
import { ArtifactRow, type ArtifactTreeActions } from './ArtifactTree'
import {
  loadWorkspaceArtifacts,
  type ArtifactRecord,
  type ArtifactSource
} from './load-workspace-artifacts'

const NO_SOURCES: readonly ArtifactSource[] = []

type Creating = { source: ArtifactSource; parent: ArtifactRecord | null }

function useArtifactSources(): {
  sources: readonly ArtifactSource[]
  botName: string | null
  bot: ReturnType<typeof useBotForWorkspace>
} {
  const activeWorkspaceKey = useAppStore((state) => state.activeWorkspaceKey)
  const activeWorktreeId = useAppStore((state) => state.activeWorktreeId)
  // Primitives, so a fresh worktree object never re-renders the panel in a loop.
  const activePath = useAppStore((state) =>
    state.activeWorktreeId
      ? (state.getKnownWorktreeById(state.activeWorktreeId)?.path ?? null)
      : null
  )
  const activeName = useAppStore((state) =>
    state.activeWorktreeId
      ? (state.getKnownWorktreeById(state.activeWorktreeId)?.displayName ?? '')
      : ''
  )
  const bot = useBotForWorkspace(activeWorkspaceKey)
  const folderWorkspaces = useAppStore((state) => state.folderWorkspaces)
  const worktreesByRepo = useAppStore((state) => state.worktreesByRepo)
  const repos = useAppStore((state) => state.repos)
  const sources = useMemo((): readonly ArtifactSource[] => {
    if (!bot) {
      if (!activeWorktreeId || !activePath) {
        return NO_SOURCES
      }
      const connectionId = getConnectionId(activeWorktreeId) ?? undefined
      return [
        {
          worktreeId: activeWorktreeId,
          projectName: activeName,
          rootPath: activePath,
          ...(connectionId ? { connectionId } : {})
        }
      ]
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
  }, [activeName, activePath, activeWorktreeId, bot, folderWorkspaces, repos, worktreesByRepo])
  return { sources, botName: bot?.name ?? null, bot }
}

export default function ArtifactsPanel(): React.JSX.Element {
  const dockedFileId = useAppStore(
    (state) => dockedArtifactOf(state, state.activeWorktreeId)?.id ?? null
  )
  return dockedFileId ? <DockedArtifactEditor fileId={dockedFileId} /> : <ArtifactList />
}

function ArtifactList(): React.JSX.Element {
  const t = useTranslate()
  const { sources, botName, bot } = useArtifactSources()
  const [artifacts, setArtifacts] = useState<ArtifactRecord[]>([])
  const [loading, setLoading] = useState(false)
  const [nonce, setNonce] = useState(0)
  const [filter, setFilter] = useState('')
  const [creating, setCreating] = useState<Creating | null>(null)
  const [dragged, setDragged] = useState<ArtifactRecord | null>(null)
  const [overRoot, setOverRoot] = useState<string | null>(null)
  const refresh = useCallback(() => setNonce((value) => value + 1), [])

  useEffect(() => {
    if (sources.length === 0) {
      setArtifacts([])
      setLoading(false)
      return
    }
    let cancelled = false
    setLoading(true)
    void loadWorkspaceArtifacts(sources).then((loaded) => {
      if (!cancelled) {
        setArtifacts(
          bot ? loaded.filter((artifact) => artifactBelongsToBot(artifact, bot)) : loaded
        )
        setLoading(false)
      }
    })
    return () => {
      cancelled = true
    }
  }, [bot, sources, nonce])

  const needle = filter.trim().toLowerCase()
  const groups = useMemo(() => {
    const shown = needle
      ? artifacts.filter(
          (artifact) =>
            artifact.title.toLowerCase().includes(needle) ||
            artifact.tags.some((tag) => tag.toLowerCase().includes(needle))
        )
      : artifacts
    return sources
      .map((source) => ({
        source,
        rows: shown.filter((artifact) => artifact.worktreeId === source.worktreeId)
      }))
      .filter((group) => group.rows.length > 0 || (!bot && group.source === sources[0]))
  }, [artifacts, bot, needle, sources])

  const sourceOf = (artifact: ArtifactRecord): ArtifactSource | undefined =>
    sources.find((source) => source.worktreeId === artifact.worktreeId)

  const move = (artifact: ArtifactRecord, target: ArtifactRecord | null): void => {
    const source = sourceOf(artifact)
    if (!source || (target && target.worktreeId !== artifact.worktreeId)) {
      return
    }
    void moveArtifact(artifact, target, source.rootPath)
      .then((moved) => moved && refresh())
      .catch(() => toast.error(t('artifacts.moveFailed', 'The artifact could not be moved.')))
  }

  const actions: ArtifactTreeActions = {
    dragged,
    setDragged,
    onMove: move,
    onAddChild: (parent) => {
      const source = sourceOf(parent)
      if (source) {
        setCreating({ source, parent })
      }
    }
  }

  const create = (title: string, kind: ArtifactKind): void => {
    if (!creating) {
      return
    }
    const { source, parent } = creating
    setCreating(null)
    void createArtifact({
      rootPath: source.rootPath,
      worktreeId: source.worktreeId,
      connectionId: source.connectionId,
      parent,
      title,
      kind
    })
      .then(refresh)
      .catch(() => toast.error(t('artifacts.createFailed', 'The artifact could not be created.')))
  }

  const header = botName ?? t('artifacts.title', 'Artifacts')
  return (
    <div className="flex min-h-0 flex-1 flex-col" data-artifacts-panel="">
      <div className="flex items-center gap-1 px-3 pt-2 pb-1">
        <p className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{header}</p>
        <LienzoIconAction label={t('artifacts.refresh', 'Refresh')} onClick={refresh}>
          <RotateCw className="size-3.5" />
        </LienzoIconAction>
        <LienzoIconAction
          label={t('artifacts.new', 'New artifact')}
          disabled={sources.length === 0}
          onClick={() => sources[0] && setCreating({ source: sources[0], parent: null })}
        >
          <Plus className="size-4" />
        </LienzoIconAction>
      </div>
      {artifacts.length > 0 ? (
        <div className="px-3 pb-1">
          <div className="flex h-7 items-center gap-2 rounded-md border border-border bg-background px-2">
            <Search className="size-3.5 shrink-0 text-muted-foreground" />
            <input
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              placeholder={t('artifacts.filter', 'Search by name or tag')}
              className="min-w-0 flex-1 bg-transparent text-xs outline-none placeholder:text-muted-foreground"
            />
          </div>
        </div>
      ) : null}
      {creating && !creating.parent ? (
        <ArtifactCreateForm
          parentTitle={null}
          onCreate={create}
          onCancel={() => setCreating(null)}
        />
      ) : null}
      <div className="min-h-0 flex-1 overflow-auto pb-3 scrollbar-sleek">
        {loading && artifacts.length === 0 ? (
          <p className="px-3 py-3 text-xs text-muted-foreground">
            {t('artifacts.loading', 'Loading')}
          </p>
        ) : artifacts.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center px-4 text-center text-muted-foreground">
            <Library className="mb-3 size-7 opacity-50" />
            <p className="text-sm font-medium">
              {bot
                ? t('artifacts.emptyBot', 'This bot has no artifacts.')
                : sources.length === 0
                  ? t('artifacts.noProject', 'Open a project to see its artifacts.')
                  : t('artifacts.emptyProject', 'This project has no artifacts yet.')}
            </p>
          </div>
        ) : (
          groups.map(({ source, rows }) => (
            <section key={source.worktreeId}>
              <h2
                onDragOver={(event) => {
                  if (dragged?.worktreeId === source.worktreeId) {
                    event.preventDefault()
                    setOverRoot(source.worktreeId)
                  }
                }}
                onDragLeave={() => setOverRoot(null)}
                onDrop={(event) => {
                  event.preventDefault()
                  setOverRoot(null)
                  if (dragged) {
                    move(dragged, null)
                  }
                }}
                className={cn(
                  'mx-2 mt-2 rounded-md px-1 py-1 text-2xs font-semibold tracking-wider text-muted-foreground uppercase',
                  overRoot === source.worktreeId && 'bg-sidebar-accent ring-1 ring-ring'
                )}
              >
                {source.projectName}
              </h2>
              <ul className="px-1">
                {nestArtifacts(rows).map((node) => (
                  <ArtifactRow key={node.item.id} node={node} depth={0} actions={actions} />
                ))}
              </ul>
            </section>
          ))
        )}
        {creating?.parent ? (
          <ArtifactCreateForm
            parentTitle={creating.parent.title}
            onCreate={create}
            onCancel={() => setCreating(null)}
          />
        ) : null}
      </div>
    </div>
  )
}
