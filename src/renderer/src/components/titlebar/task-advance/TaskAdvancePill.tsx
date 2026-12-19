import { ChevronDown } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { AgentProgressRing } from '@/components/agent/status/AgentProgressRing'
import { activateWorktreeAgentPane } from '@/components/sidebar/workspace-card/activity/use-worktree-agent-activation'
import { useTranslate } from '@/i18n/use-translate'
import { useTaskAdvanceModel } from './task-advance-live'
import type { TaskAdvanceTask } from './task-advance'
import './task-advance.css'

function TaskAdvanceDetail({ task }: { task: TaskAdvanceTask }): React.JSX.Element {
  const t = useTranslate()
  if (!task.hasSteps) {
    return <span className="task-advance-meta">{t('taskAdvance.working', 'trabajando')}</span>
  }
  const steps = t('taskAdvance.steps', '{{done}} de {{total}} pasos', {
    done: task.completed,
    total: task.total
  })
  return (
    <span className="task-advance-meta">
      {task.agentLabel}
      {task.currentStep ? ` · ${task.currentStep} · ` : ' · '}
      <span className="task-advance-mono">{steps}</span>
    </span>
  )
}

export function TaskAdvancePill(): React.JSX.Element | null {
  const t = useTranslate()
  const model = useTaskAdvanceModel()
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const panelId = useId()

  if (!model && open) {
    setOpen(false)
  }

  useEffect(() => {
    if (!open) {
      return undefined
    }
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') {
        return
      }
      setOpen(false)
      buttonRef.current?.focus()
    }
    const onPointer = (event: PointerEvent): void => {
      const target = event.target
      if (target instanceof Node && rootRef.current?.contains(target)) {
        return
      }
      setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPointer)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPointer)
    }
  }, [open])

  if (!model) {
    return null
  }

  const running = t('taskAdvance.running', '{{count}} en marcha', { count: model.runningCount })
  const label =
    model.percent === null
      ? running
      : t('taskAdvance.openPercent', '{{percent}}%, {{count}} en marcha', {
          percent: model.percent,
          count: model.runningCount
        })

  const openTask = (task: TaskAdvanceTask): void => {
    if (!task.worktreeId || !task.tabId) {
      return
    }
    activateWorktreeAgentPane(task.worktreeId, task.tabId, task.paneKey)
    setOpen(false)
  }

  return (
    <div className="task-advance titlebar-no-drag" ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className="task-advance-button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={label}
        onClick={() => setOpen((value) => !value)}
      >
        <span aria-hidden="true">
          <AgentProgressRing
            percent={model.percent ?? 0}
            label={model.percent === null ? t('taskAdvance.working', 'trabajando') : undefined}
            className="task-advance-ring"
          />
        </span>
        {model.percent !== null ? (
          <span className="task-advance-mono">{model.percent}%</span>
        ) : null}
        <span className="task-advance-count">{running}</span>
        <ChevronDown className="task-advance-chevron" size={14} aria-hidden="true" />
      </button>
      {open ? (
        <div
          id={panelId}
          className="task-advance-panel"
          role="region"
          aria-label={t('taskAdvance.panel', 'Tareas en marcha')}
        >
          {model.tasks.map((task) => (
            <button
              key={task.paneKey}
              type="button"
              className="task-advance-row"
              disabled={!task.worktreeId || !task.tabId}
              onClick={() => openTask(task)}
            >
              <span className="task-advance-row-top">
                <span
                  className="task-advance-dot"
                  style={task.color ? { backgroundColor: task.color } : undefined}
                />
                <span className="task-advance-name">{task.name}</span>
                {task.percent !== null ? (
                  <span className="task-advance-mono">{task.percent}%</span>
                ) : null}
              </span>
              {task.hasSteps ? (
                <span className="task-advance-track" aria-hidden="true">
                  <span className="task-advance-fill" style={{ width: `${task.percent ?? 0}%` }} />
                </span>
              ) : null}
              <TaskAdvanceDetail task={task} />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}
