import { useCallback, useEffect, useState } from 'react'

/** Used when the header is missing or unreadable: the API's window is 60 s */
const FALLBACK_SECONDS = 60

/**
 * Seconds until the API accepts requests again, from the throttler's
 * `Retry-After` header (exposed through CORS by the backend).
 */
export function retryAfterSeconds(response: Response): number {
  const seconds = Number(response.headers.get('Retry-After'))
  return Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : FALLBACK_SECONDS
}

/** "42 segundos", "1 segundo", "1 minuto y 5 segundos" — or the English equivalent */
export function formatWait(totalSeconds: number, lang: 'es' | 'en'): string {
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  const unit = (n: number, es: [string, string], en: [string, string]) =>
    `${n} ${(lang === 'es' ? es : en)[n === 1 ? 0 : 1]}`
  const min = unit(minutes, ['minuto', 'minutos'], ['minute', 'minutes'])
  const sec = unit(seconds, ['segundo', 'segundos'], ['second', 'seconds'])
  if (minutes === 0) return sec
  if (seconds === 0) return min
  return `${min} ${lang === 'es' ? 'y' : 'and'} ${sec}`
}

/**
 * Countdown in whole seconds. `start(n)` (re)starts it; `seconds` reaches 0
 * when the wait is over.
 */
export function useCountdown() {
  const [endsAt, setEndsAt] = useState<number | null>(null)
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (endsAt === null) return
    const id = setInterval(() => {
      const current = Date.now()
      setNow(current)
      if (current >= endsAt) {
        setEndsAt(null)
        clearInterval(id)
      }
    }, 250)
    return () => clearInterval(id)
  }, [endsAt])

  const start = useCallback((seconds: number) => {
    const current = Date.now()
    setNow(current)
    setEndsAt(current + seconds * 1000)
  }, [])

  const seconds = endsAt === null ? 0 : Math.max(0, Math.ceil((endsAt - now) / 1000))
  return { seconds, start }
}
