'use client'
import { useState } from 'react'
import { formatWait, retryAfterSeconds, useCountdown } from '@/lib/rateLimit'

const copy = {
  es: {
    title: 'Unirse a Sala',
    desc: '¿Tienes un código? Introdúcelo para empezar.',
    joinBtn: 'Entrar a la Sala',
    errPinLength: 'El PIN debe tener 8 caracteres.',
    errNotFound: 'PIN inválido o sala inexistente.',
    errRateLimited: (wait: string) => `Demasiados intentos. Podés volver a probar en ${wait}.`,
    errNetwork: 'No se pudo conectar con el servidor. Intentá de nuevo.',
  },
  en: {
    title: 'Join Room',
    desc: 'Have a code? Enter it to get started.',
    joinBtn: 'Enter Room',
    errPinLength: 'PIN must be 8 characters.',
    errNotFound: 'Invalid PIN or room not found.',
    errRateLimited: (wait: string) => `Too many attempts. You can try again in ${wait}.`,
    errNetwork: 'Could not reach the server. Please try again.',
  },
}

interface Props {
  lang: 'es' | 'en'
  onJoin: (roomId: string) => void
}

export default function JoinRoomCard({ lang, onJoin }: Props) {
  const [pin, setPin] = useState('')
  const [error, setError] = useState<string | null>(null)
  const wait = useCountdown()
  const t = copy[lang]

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (pin.length < 8) return setError(t.errPinLength)

    let response: Response
    try {
      response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/rooms/join/${pin.toUpperCase()}`)
    } catch {
      return setError(t.errNetwork)
    }
    // A 429 used to read as "invalid PIN", which sends people retyping it
    if (response.status === 429) return wait.start(retryAfterSeconds(response))
    if (response.status === 404) return setError(t.errNotFound)
    if (!response.ok) return setError(t.errNetwork)
    const room = await response.json()
    onJoin(room.id)
  }

  return (
    <section
      aria-labelledby="unirse-sala-heading"
      className="card p-8 flex flex-col justify-center animate-fade-up [animation-delay:450ms]"
    >
      <h2 id="unirse-sala-heading" className="font-serif text-3xl font-medium text-ink mb-2">{t.title}</h2>
      <p className="text-muted mb-6 text-sm">{t.desc}</p>

      <form onSubmit={handleSubmit} className="space-y-4">
        <input
          type="text"
          placeholder="Ej: R73EMU12"
          maxLength={8}
          className="field field-pin text-center text-xl"
          onChange={(e) => { setError(null); setPin(e.target.value) }}
        />
        {(error || wait.seconds > 0) && (
          <p role="alert" className="text-sm text-danger bg-danger-soft rounded-[var(--radius-control)] px-3 py-2">
            {wait.seconds > 0 ? t.errRateLimited(formatWait(wait.seconds, lang)) : error}
          </p>
        )}
        <button
          disabled={wait.seconds > 0}
          className="btn btn-marker w-full"
        >
          {t.joinBtn}
        </button>
      </form>
    </section>
  )
}
