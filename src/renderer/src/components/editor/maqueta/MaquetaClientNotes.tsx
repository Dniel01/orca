import { useEffect, useState } from 'react'
import { Heart } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { maquetaClientNotes, type MaquetaClientNote } from './maqueta-share-client'

/** What the people a mockup was shared with said about it, newest last. */
export function MaquetaClientNotes({ slug }: { slug: string }): React.JSX.Element {
  const t = useTranslate()
  const [notes, setNotes] = useState<MaquetaClientNote[] | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    maquetaClientNotes(slug)
      .then((next) => !cancelled && setNotes(next))
      .catch(() => !cancelled && setFailed(true))
    return () => {
      cancelled = true
    }
  }, [slug])

  return (
    <aside className="flex w-72 shrink-0 flex-col gap-3 overflow-y-auto border-l border-border bg-background p-3">
      <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        {t('maqueta.notes.title', 'Notas de clientes')}
      </span>
      {failed ? (
        <p className="text-sm text-muted-foreground">
          {t('maqueta.notes.failed', 'No se pudieron cargar las notas.')}
        </p>
      ) : notes === null ? null : notes.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {t('maqueta.notes.empty', 'Todavía nadie ha dejado notas en esta maqueta.')}
        </p>
      ) : (
        <ol className="grid gap-2">
          {notes.map((note, index) => {
            const liked = note.ancla?.tipo === 'me_gusta'
            return (
              <li
                key={note.id}
                className="grid grid-cols-[22px_1fr] gap-2 rounded-md border border-border p-2 text-sm"
              >
                <span
                  className={`grid size-[22px] place-items-center rounded-full text-xs font-medium text-white ${liked ? 'bg-rose-600' : 'bg-blue-600'}`}
                >
                  {liked ? <Heart className="size-3 fill-current" /> : index + 1}
                </span>
                <div className="min-w-0">
                  <p className="text-foreground">{note.texto}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {[note.autor_email, note.ancla?.etiqueta && `«${note.ancla.etiqueta}»`]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
              </li>
            )
          })}
        </ol>
      )}
    </aside>
  )
}
