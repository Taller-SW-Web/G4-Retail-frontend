import { useCallback, useEffect, useState } from 'react'
import { calcularCarrito, type CalculoCarrito } from '../api/carritoApi'
import { ApiError } from '../api/http'
import type { PrendaElegida } from '../lib/cambioDirecto'

interface Resultado {
  clave: string
  calculo: CalculoCarrito | null
  error: string | null
}

/**
 * Precio vigente de las prendas nuevas de un cambio (F9 · RF-25), con las promociones que aplica
 * Productos. Es el mismo cálculo con el que el backend registra el cambio (§5.4), así que la
 * diferencia que ve el vendedor es la que se cobra.
 */
export function useCotizacionCambio(nuevas: PrendaElegida[]) {
  const [resultado, setResultado] = useState<Resultado | null>(null)
  const [intento, setIntento] = useState(0)
  const clave = `${intento}|${nuevas.map((p) => `${p.sku}x${p.cantidad}`).join(',')}`

  useEffect(() => {
    if (nuevas.length === 0) return
    let vigente = true
    calcularCarrito(
      { items: nuevas.map(({ sku, cantidad }) => ({ sku, cantidad })) },
      Object.fromEntries(nuevas.map((p) => [p.sku, p.precioUnitario])),
    )
      .then((calculo) => vigente && setResultado({ clave, calculo, error: null }))
      .catch((causa: unknown) => {
        if (!vigente) return
        const error = causa instanceof ApiError ? causa.message : 'No se pudo calcular el precio vigente.'
        setResultado({ clave, calculo: null, error })
      })
    return () => {
      vigente = false
    }
    // La clave resume las prendas y sus cantidades.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave])

  const reintentar = useCallback(() => setIntento((n) => n + 1), [])
  const actual = nuevas.length > 0 && resultado?.clave === clave ? resultado : null
  return {
    calculo: actual?.calculo ?? null,
    error: actual?.error ?? null,
    calculando: nuevas.length > 0 && actual === null,
    reintentar,
  }
}
