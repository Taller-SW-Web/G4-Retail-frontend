import { IconAlertTriangle, IconKey } from '@tabler/icons-react'
import { useState, type FormEvent } from 'react'
import { useAuthStore } from '../../../store/authStore'
import Button from '../../atoms/Button'

type CodigoAccesoFormProps = {
  /** Correo enmascarado al que G7 envió el código. */
  destino: string | null
  onLogin: () => void
}

/** F1 · RF-01: segundo paso del inicio de sesión cuando la cuenta de G7 tiene segundo factor. */
export default function CodigoAccesoForm({ destino, onLogin }: CodigoAccesoFormProps) {
  const [codigo, setCodigo] = useState('')
  const { confirmarCodigo, reenviarCodigo, cancelarDesafio, cargando, error } = useAuthStore()

  const enviar = async (evento: FormEvent) => {
    evento.preventDefault()
    if (await confirmarCodigo(codigo)) onLogin()
    else setCodigo('')
  }

  return (
    <form className="space-y-5" onSubmit={enviar}>
      <p className="text-sm text-[var(--color-text-secondary)]">
        Seguridad envió un código de 6 dígitos a {destino ?? 'tu correo'}. Vence en 5 minutos.
      </p>
      <label className="block">
        <span className="mb-2 flex items-center gap-2 text-sm font-semibold text-[var(--color-text-primary)]">
          <IconKey size={16} /> Código de verificación
        </span>
        <input
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus
          required
          pattern="[0-9]{6}"
          maxLength={6}
          value={codigo}
          onChange={(evento) => setCodigo(evento.target.value.replace(/\D/g, ''))}
          className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-surface-cloud)] px-4 py-3 text-center text-xl tracking-[0.4em] outline-none transition focus:border-[var(--color-accent-signal)] focus:ring-2 focus:ring-[var(--color-accent-signal-soft)]"
        />
      </label>

      {error && (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-[var(--color-error)] bg-[var(--color-error-bg)] px-4 py-3 text-sm text-[var(--color-error)]"
        >
          <IconAlertTriangle size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}

      <Button type="submit" className="w-full py-3" disabled={cargando || codigo.length !== 6}>
        {cargando ? 'Verificando…' : 'Confirmar código'}
      </Button>
      <div className="flex flex-wrap justify-between gap-2">
        <Button type="button" variant="secondary" disabled={cargando} onClick={() => void reenviarCodigo()}>
          Enviar otro código
        </Button>
        <Button type="button" variant="secondary" disabled={cargando} onClick={cancelarDesafio}>
          Usar otra cuenta
        </Button>
      </div>
    </form>
  )
}
