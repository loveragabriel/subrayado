'use client'
import { Suspense, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { formatWait, retryAfterSeconds, useCountdown } from '@/lib/rateLimit'

type Failure =
  | { kind: 'no_token' }
  | { kind: 'rejected'; message: string }
  | { kind: 'rate_limited' }
  | { kind: 'network' }

const failureTitle: Record<Failure['kind'], string> = {
  no_token: 'Link incompleto',
  rejected: 'No se pudo activar la sala',
  rate_limited: 'Demasiados intentos',
  network: 'Sin conexión',
}

function Card({ children }: { children: React.ReactNode }) {
  return (
    <div className="max-w-md w-full bg-sheet rounded-[var(--radius-card)] shadow-[var(--shadow-float)] border border-line p-8 text-center">
      {children}
    </div>
  )
}

function ActivateContent() {
  const router = useRouter()
  const token = useSearchParams().get('token')
  const [fetchFailure, setFetchFailure] = useState<Failure | null>(null)
  const [attempt, setAttempt] = useState(0)
  const { seconds: waitSeconds, start: startWait } = useCountdown()
  const failure: Failure | null = token ? fetchFailure : { kind: 'no_token' }

  useEffect(() => {
    if (!token) return
    let cancelled = false

    const verify = async () => {
      let res: Response
      try {
        res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/rooms/verify?token=${encodeURIComponent(token)}`)
      } catch {
        if (!cancelled) setFetchFailure({ kind: 'network' })
        return
      }
      if (cancelled) return
      if (res.status === 429) {
        startWait(retryAfterSeconds(res))
        setFetchFailure({ kind: 'rate_limited' })
        return
      }
      const data = await res.json().catch(() => ({}))
      if (cancelled) return
      if (!res.ok) {
        setFetchFailure({ kind: 'rejected', message: data.message || 'El link no es válido.' })
        return
      }
      localStorage.setItem(`adminToken:${data.roomId}`, data.adminToken)
      router.replace(`/room/${data.roomId}`)
    }
    verify()
    return () => {
      cancelled = true
    }
  }, [token, router, attempt, startWait])

  if (!failure) {
    return (
      <Card>
        <p className="text-ink-soft animate-pulse">Activando sala...</p>
      </Card>
    )
  }

  const body = {
    no_token: 'Al link de activación le falta una parte. Abrilo de nuevo desde el mail que te enviamos.',
    rejected: failure.kind === 'rejected' ? failure.message : '',
    rate_limited:
      waitSeconds > 0
        ? `Hubo muchos intentos en poco tiempo. Podés volver a intentar en ${formatWait(waitSeconds, 'es')}.`
        : 'Ya podés volver a intentar.',
    network: 'No se pudo conectar con el servidor. Revisá tu conexión e intentá de nuevo.',
  }[failure.kind]

  // Retrying helps only when the problem is temporary
  const canRetry = failure.kind === 'rate_limited' || failure.kind === 'network'

  return (
    <Card>
      <div role="alert">
        <h1 className="text-xl font-bold text-ink mb-2">{failureTitle[failure.kind]}</h1>
        <p className="text-ink-soft mb-6">{body}</p>
      </div>
      <div className="flex flex-col sm:flex-row gap-3 justify-center">
        {canRetry && (
          <button
            onClick={() => {
              setFetchFailure(null)
              setAttempt((n) => n + 1)
            }}
            disabled={waitSeconds > 0}
            className="bg-ink hover:bg-ink-soft text-white px-4 py-2 rounded-lg font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {waitSeconds > 0 ? `Reintentar (${waitSeconds})` : 'Reintentar'}
          </button>
        )}
        <Link
          href="/"
          className="border border-line hover:bg-paper-deep text-ink-soft px-4 py-2 rounded-lg font-semibold transition-colors"
        >
          Volver al inicio
        </Link>
      </div>
    </Card>
  )
}

export default function ActivatePage() {
  return (
    <main className="min-h-screen bg-paper-deep flex flex-col items-center justify-center gap-8 p-6">
      <Link href="/" className="text-4xl font-extrabold text-ink tracking-tight">
        Subrayado
      </Link>
      <Suspense
        fallback={
          <Card>
            <p className="text-ink-soft">Cargando...</p>
          </Card>
        }
      >
        <ActivateContent />
      </Suspense>
    </main>
  )
}
