'use client'
import { useEffect } from 'react'

type Lang = 'es' | 'en'

/** Error codes the gateway sends on the `error` event, plus client-side ones */
export type SocketErrorCode =
  | 'ROOM_NOT_FOUND'
  | 'ROOM_FULL'
  | 'RATE_LIMIT_EXCEEDED'
  | 'INVALID_PAYLOAD'
  | 'NOT_IN_ROOM'
  | 'HIGHLIGHT_ERROR'
  | 'ADD_WORD_ERROR'
  | 'INTERNAL_ERROR'
  | 'OFFLINE'
  | 'SELECTION_TOO_LARGE'

const errorCopy: Record<Lang, Record<SocketErrorCode, string>> = {
  es: {
    ROOM_NOT_FOUND: 'Esta sala no existe o ya no está disponible.',
    ROOM_FULL: 'La sala está llena (máximo 20 personas conectadas). Probá de nuevo en un rato.',
    RATE_LIMIT_EXCEEDED: 'Estás subrayando muy rápido. Esperá un minuto y volvé a intentar.',
    INVALID_PAYLOAD: 'No se pudo guardar: la selección no es válida.',
    NOT_IN_ROOM: 'Se perdió la conexión con la sala. Reconectando…',
    HIGHLIGHT_ERROR: 'No se pudo guardar el subrayado. Intentá de nuevo.',
    ADD_WORD_ERROR: 'No se pudo agregar la palabra al glosario. Intentá de nuevo.',
    INTERNAL_ERROR: 'Ocurrió un error en el servidor. Intentá de nuevo.',
    OFFLINE: 'Sin conexión con la sala: no se guardó. Intentá de nuevo cuando se reconecte.',
    SELECTION_TOO_LARGE: 'La selección es demasiado larga. Probá subrayando por partes.',
  },
  en: {
    ROOM_NOT_FOUND: 'This room does not exist or is no longer available.',
    ROOM_FULL: 'The room is full (up to 20 people connected). Try again in a while.',
    RATE_LIMIT_EXCEEDED: 'You are highlighting too fast. Wait a minute and try again.',
    INVALID_PAYLOAD: 'Could not save: the selection is not valid.',
    NOT_IN_ROOM: 'Lost the connection to the room. Reconnecting…',
    HIGHLIGHT_ERROR: 'Could not save the highlight. Please try again.',
    ADD_WORD_ERROR: 'Could not add the word to the glossary. Please try again.',
    INTERNAL_ERROR: 'Something went wrong on the server. Please try again.',
    OFFLINE: 'Not connected to the room: nothing was saved. Try again once it reconnects.',
    SELECTION_TOO_LARGE: 'The selection is too long. Try highlighting it in parts.',
  },
}

const bannerCopy = {
  es: {
    connecting: 'Conectando con la sala…',
    reconnecting: 'Conexión perdida. Reintentando… Lo que subrayes no se guarda hasta reconectar.',
    retry: 'Reintentar',
    close: 'Cerrar',
  },
  en: {
    connecting: 'Connecting to the room…',
    reconnecting: 'Connection lost. Retrying… Highlights are not saved until it reconnects.',
    retry: 'Retry',
    close: 'Close',
  },
}

export function socketErrorMessage(code: string, lang: Lang): string {
  const copy = errorCopy[lang]
  return code in copy ? copy[code as SocketErrorCode] : copy.INTERNAL_ERROR
}

export type ConnectionState =
  | { kind: 'connecting' }
  | { kind: 'joined' }
  | { kind: 'reconnecting' }
  | { kind: 'blocked'; code: SocketErrorCode }

/** Strip under the header; renders nothing once the room is joined */
export function ConnectionBanner({
  state,
  lang,
  onRetry,
}: {
  state: ConnectionState
  lang: Lang
  onRetry: () => void
}) {
  if (state.kind === 'joined') return null
  const t = bannerCopy[lang]

  if (state.kind === 'blocked') {
    return (
      <div role="alert" className="bg-red-600 text-white text-sm px-4 py-2 flex items-center justify-between gap-4">
        <span>{socketErrorMessage(state.code, lang)}</span>
        <button
          onClick={onRetry}
          className="shrink-0 bg-white/20 hover:bg-white/30 px-3 py-1 rounded font-semibold transition-colors"
        >
          {t.retry}
        </button>
      </div>
    )
  }

  return (
    <div role="status" className="bg-amber-400 text-slate-900 text-sm px-4 py-2">
      {state.kind === 'connecting' ? t.connecting : t.reconnecting}
    </div>
  )
}

const TOAST_MS = 5000

/** Transient error for a single action (highlight, glossary word) */
export function ErrorToast({
  toast,
  lang,
  onClose,
}: {
  toast: { code: string; id: number } | null
  lang: Lang
  onClose: () => void
}) {
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(onClose, TOAST_MS)
    return () => clearTimeout(timer)
  }, [toast, onClose])

  if (!toast) return null

  return (
    <div
      role="alert"
      className="fixed bottom-4 right-4 z-50 max-w-sm bg-slate-900 text-white text-sm rounded-lg shadow-lg px-4 py-3 flex items-start gap-3"
    >
      <span className="flex-1">{socketErrorMessage(toast.code, lang)}</span>
      <button onClick={onClose} aria-label={bannerCopy[lang].close} className="text-slate-300 hover:text-white leading-none">
        ×
      </button>
    </div>
  )
}
