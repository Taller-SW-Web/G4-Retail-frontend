import { useEffect, useRef } from 'react'
import { turnoActual } from '../api/caja'
import { useCajaStore } from '../store/caja'

export const REVISION_TURNO_MS = 30_000
const REINTENTO_MS = 5_000

/**
 * F8 · RF-20: mantiene al día el turno de la tienda. La caja es una sola para todos los vendedores,
 * así que otra persona puede abrirla o cerrarla mientras esta pantalla sigue abierta.
 *
 * Si la consulta falla no se da la caja por cerrada: se conserva lo último que se sabía y, si aún no
 * se sabe nada, se reintenta.
 *
 * @param pausado con un cobro o un cambio en curso no se toca el turno de la pantalla
 */
export function useTurnoVigente(pausado = false): void {
  const enPausa = useRef(pausado)
  useEffect(() => {
    enPausa.current = pausado
  }, [pausado])

  useEffect(() => {
    let vigente = true
    let reintento: number | undefined

    const revisar = async () => {
      if (enPausa.current) return
      const { caja, setCaja } = useCajaStore.getState()
      try {
        const turno = await turnoActual()
        // Si entretanto se abrió o cerró la caja en esta pantalla, manda ese cambio.
        const igual = turno.estado === caja?.estado && turno.turnoId === caja?.turnoId
        if (vigente && !enPausa.current && !igual && useCajaStore.getState().caja === caja) setCaja(turno)
      } catch {
        if (vigente && caja === null) reintento = window.setTimeout(() => void revisar(), REINTENTO_MS)
      }
    }
    const alVolver = () => void revisar()

    void revisar()
    const reloj = window.setInterval(alVolver, REVISION_TURNO_MS)
    window.addEventListener('focus', alVolver)
    return () => {
      vigente = false
      window.clearTimeout(reintento)
      window.clearInterval(reloj)
      window.removeEventListener('focus', alVolver)
    }
  }, [])
}
