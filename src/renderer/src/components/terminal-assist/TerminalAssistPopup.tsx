import type { TerminalAssistSuggestion } from '../../../../shared/terminal-assist/terminal-assist-types'

export type TerminalAssistView = {
  visible: boolean
  mode: 'complete' | 'ask'
  /** Pixel spot inside the pane: just under (or above) the line being typed. */
  left: number
  top: number
  placeAbove: boolean
  maxWidth: number
  suggestions: TerminalAssistSuggestion[]
  selected: number
  aiState: 'idle' | 'thinking' | 'failed'
  aiLabel: string
  /** For `ask` mode: the request, shown back while the AI works. */
  askText: string
}

const SOURCE_LABEL: Record<TerminalAssistSuggestion['source'], string> = {
  history: 'lo usaste antes',
  project: 'del proyecto',
  git: 'git',
  ai: ''
}

function Key({ children }: { children: string }): React.JSX.Element {
  return <b className="font-semibold text-[#C9D1D9]">{children}</b>
}

function AiBadge(): React.JSX.Element {
  return (
    <span className="rounded-[5px] bg-[#2A2240] px-[7px] py-[2px] text-[11px] font-semibold text-[#C4B5FD]">
      IA
    </span>
  )
}

/** The list under the command line. Solid colors only: it must read clearly over any terminal theme. */
export function TerminalAssistPopup({
  view,
  onPick
}: {
  view: TerminalAssistView
  onPick: (index: number) => void
}): React.JSX.Element | null {
  if (!view.visible) {
    return null
  }
  const asking = view.mode === 'ask'
  const steps = asking && view.suggestions.length > 1
  return (
    <div
      role="listbox"
      aria-label="Sugerencias de comandos"
      data-terminal-assist-popup
      className="pointer-events-auto absolute z-30 overflow-hidden rounded-[10px] border border-[#2A313C] bg-[#161A21] font-sans text-[#E6E8EB]"
      style={{
        left: view.left,
        ...(view.placeAbove ? { bottom: view.top } : { top: view.top }),
        width: Math.min(620, view.maxWidth),
        boxShadow: '0 12px 32px rgba(0,0,0,0.45)'
      }}
      // Keep focus in the terminal: clicking a row must not steal the keyboard from xterm.
      onMouseDown={(event) => event.preventDefault()}
    >
      {asking ? (
        <div className="flex items-center gap-2 border-b border-[#232833] px-3.5 py-2.5">
          <AiBadge />
          <span className="truncate text-[12.5px] text-[#A9B0BC]">
            {view.aiState === 'thinking'
              ? 'Pensando cómo hacerlo…'
              : view.suggestions.length
                ? steps
                  ? 'Esto haría, en este orden:'
                  : 'Esto haría:'
                : view.aiState === 'failed'
                  ? 'La IA no pudo responder ahora. Prueba otra vez.'
                  : `Pulsa Enter y se lo pido a la IA: “${view.askText}”`}
          </span>
        </div>
      ) : null}

      {asking && view.suggestions.length ? (
        <div className="bg-[#1C2230] px-3.5 py-3 font-mono text-[13px] leading-[1.8] text-[#E6E8EB]">
          {view.suggestions.map((step) => (
            <div key={step.command} className="flex gap-3">
              <span className="min-w-0 flex-1 break-all">{step.command}</span>
              {step.note ? (
                <span className="shrink-0 font-sans text-[11.5px] text-[#8B93A1]">{step.note}</span>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}

      {!asking
        ? view.suggestions.map((suggestion, index) => {
            const selected = index === view.selected
            return (
              <div
                key={`${suggestion.source}:${suggestion.command}`}
                role="option"
                aria-selected={selected}
                className={`flex cursor-pointer items-center gap-2.5 px-3.5 py-2 ${selected ? 'bg-[#1C2230]' : 'hover:bg-[#1A1F27]'}`}
                onClick={() => onPick(index)}
              >
                <span
                  className={`min-w-0 flex-1 truncate font-mono text-[13px] ${selected ? 'text-[#E6E8EB]' : 'text-[#C9D1D9]'}`}
                >
                  {suggestion.command}
                </span>
                {suggestion.source === 'ai' ? (
                  <>
                    {suggestion.note ? (
                      <span className="max-w-[45%] shrink-0 truncate text-[11.5px] text-[#A9B0BC]">
                        {suggestion.note}
                      </span>
                    ) : null}
                    <AiBadge />
                  </>
                ) : (
                  <span className="shrink-0 text-[11px] text-[#8B93A1]">
                    {suggestion.note ?? SOURCE_LABEL[suggestion.source]}
                  </span>
                )}
              </div>
            )
          })
        : null}

      <div className="flex gap-4 border-t border-[#232833] px-3.5 py-2 text-[11.5px] text-[#8B93A1]">
        {asking ? (
          <>
            <span>
              <Key>Enter</Key> {view.suggestions.length ? 'ponerlo en la línea' : 'preguntar'}
            </span>
            <span>
              <Key>Esc</Key> cerrar
            </span>
            <span className="ml-auto">Nada se ejecuta solo</span>
          </>
        ) : (
          <>
            <span>
              <Key>→</Key> completar
            </span>
            <span>
              <Key>↑↓</Key> elegir
            </span>
            <span>
              <Key>Esc</Key> cerrar
            </span>
            <span className="ml-auto">
              {view.aiState === 'thinking' ? 'La IA está pensando…' : view.aiLabel}
            </span>
          </>
        )}
      </div>
    </div>
  )
}
