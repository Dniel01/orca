import { useState } from 'react'
import { Check, Copy, Loader2 } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { DialogCancel, DialogError } from '@/components/ui/dialog-parts'
import { parseEmailList, shareMaqueta, type MaquetaShareLink } from './maqueta-share-client'

/** Sends one mockup to the people the owner names; each gets a personal link where they leave notes. */
export function MaquetaShareDialog({
  open,
  onOpenChange,
  slug,
  titulo,
  proyecto,
  html
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  slug: string
  titulo: string
  proyecto: string | null
  html: string
}): React.JSX.Element {
  const t = useTranslate()
  const [correos, setCorreos] = useState('')
  const [nota, setNota] = useState('')
  const [sending, setSending] = useState(false)
  const [failed, setFailed] = useState(false)
  const [links, setLinks] = useState<MaquetaShareLink[] | null>(null)
  const [copied, setCopied] = useState<string | null>(null)
  const emails = parseEmailList(correos)

  const send = async (): Promise<void> => {
    setSending(true)
    setFailed(false)
    try {
      const result = await shareMaqueta({
        slug,
        titulo,
        proyecto,
        html,
        correos: emails,
        nota: nota.trim() || null
      })
      setLinks(result.enlaces)
    } catch {
      setFailed(true)
    } finally {
      setSending(false)
    }
  }

  const close = (next: boolean): void => {
    onOpenChange(next)
    if (!next) {
      setLinks(null)
      setCorreos('')
      setNota('')
      setFailed(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent size="form">
        <DialogHeader>
          <DialogTitle>{t('maqueta.share.title', 'Compartir maqueta')}</DialogTitle>
          <DialogDescription size="compact">
            {t(
              'maqueta.share.description',
              'Cada persona recibe por correo su propio enlace. Ahí ve la maqueta y deja notas o marca lo que le gusta.'
            )}
          </DialogDescription>
        </DialogHeader>
        {links ? (
          <ul className="grid gap-2">
            {links.map((link) => (
              <li key={link.email} className="flex items-center gap-2 text-sm">
                <span className="min-w-0 flex-1 truncate">{link.email}</span>
                {link.error ? (
                  <span className="text-destructive">
                    {t('maqueta.share.badEmail', 'Correo no válido')}
                  </span>
                ) : link.enviado ? (
                  <span className="text-muted-foreground">
                    {t('maqueta.share.sent', 'Correo enviado')}
                  </span>
                ) : (
                  <Button
                    variant="ghost"
                    size="xs"
                    onClick={() => {
                      void navigator.clipboard.writeText(link.url ?? '')
                      setCopied(link.email)
                    }}
                  >
                    {copied === link.email ? <Check /> : <Copy />}
                    {t('maqueta.share.copyLink', 'Copiar enlace')}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <>
            <div className="grid gap-1.5">
              <label htmlFor="maqueta-correos" className="text-[13px] font-medium">
                {t('maqueta.share.emails', 'Correos')}
              </label>
              <Textarea
                id="maqueta-correos"
                rows={2}
                value={correos}
                placeholder="cliente@ejemplo.com, socio@ejemplo.com"
                onChange={(event) => setCorreos(event.target.value)}
              />
            </div>
            <div className="grid gap-1.5">
              <label htmlFor="maqueta-nota" className="text-[13px] font-medium">
                {t('maqueta.share.message', 'Mensaje (opcional)')}
              </label>
              <Textarea
                id="maqueta-nota"
                rows={3}
                value={nota}
                onChange={(event) => setNota(event.target.value)}
              />
            </div>
            {failed ? (
              <DialogError>
                {t('maqueta.share.failed', 'No se pudo compartir. Inténtalo otra vez.')}
              </DialogError>
            ) : null}
          </>
        )}
        <DialogFooter>
          {links ? (
            <Button size="sm" onClick={() => close(false)}>
              {t('maqueta.share.done', 'Listo')}
            </Button>
          ) : (
            <>
              <DialogCancel>{t('maqueta.share.cancel', 'Cancelar')}</DialogCancel>
              <Button
                size="sm"
                disabled={sending || emails.length === 0}
                onClick={() => void send()}
              >
                {sending ? <Loader2 className="size-3.5 animate-spin" /> : null}
                {t('maqueta.share.send', 'Enviar')}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
