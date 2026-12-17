import { ArrowLeft } from 'lucide-react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { basename, dirname } from '@/lib/path'
import { useAppStore } from '@/store/index'
import type { OpenFile } from '@/store/slices/editor/types/open-file'
import { LienzoIconAction } from '../../lienzo/LienzoIconAction'

/** Right sidebar header: back to the artifact list, and the artifact's name; its path is the tooltip. */
export function DockedArtifactTitle({ file }: { file: OpenFile }): React.JSX.Element {
  const t = useTranslate()
  const name = basename(file.filePath)
  const title = /^index\.(html?|md)$/i.test(name) ? basename(dirname(file.filePath)) : name
  return (
    <div className="flex min-w-0 flex-1 items-center gap-1">
      <LienzoIconAction
        label={t('artifacts.back', 'Back to artifacts')}
        onClick={() => {
          const state = useAppStore.getState()
          if (state.activeWorktreeId) {
            state.closeDockedArtifact(state.activeWorktreeId)
          }
        }}
      >
        <ArrowLeft className="size-4" />
      </LienzoIconAction>
      <Tooltip>
        <TooltipTrigger asChild>
          <span className="min-w-0 truncate text-[13px] font-semibold text-foreground">
            {title}
          </span>
        </TooltipTrigger>
        <TooltipContent>{file.relativePath}</TooltipContent>
      </Tooltip>
    </div>
  )
}
