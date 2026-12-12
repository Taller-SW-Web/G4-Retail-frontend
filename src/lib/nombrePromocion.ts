import type { ResultadoTotales } from '../hooks/useTotalesCarrito'

const UUID = /[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/i

/**
 * Texto de la promoción para el vendedor (RF-11). Productos (G6) identifica la promoción automática
 * solo con su código interno: aquí se cambia por el título de la campaña vigente y, si no está en la
 * lista, por un texto genérico. Los cupones ya llegan con su nombre y no cambian.
 */
export function nombrePromocion(texto: string, campanas: Array<{ campanaId: string; titulo: string }>): string {
  const id = UUID.exec(texto)?.[0].toLowerCase()
  if (!id) return texto
  return campanas.find((c) => c.campanaId.toLowerCase() === id)?.titulo ?? 'Promoción vigente'
}

/** Aplica {@link nombrePromocion} a las líneas y al resumen del carrito. No toca ningún monto. */
export function conNombrePromocion<T extends Pick<ResultadoTotales, 'lineas' | 'promociones'>>(
  resultado: T,
  campanas: Array<{ campanaId: string; titulo: string }>,
): T {
  if (resultado.promociones.length === 0) return resultado
  return {
    ...resultado,
    lineas: Object.fromEntries(
      Object.entries(resultado.lineas).map(([sku, linea]) => [
        sku,
        { ...linea, promocionAplicada: linea.promocionAplicada && nombrePromocion(linea.promocionAplicada, campanas) },
      ]),
    ),
    promociones: [...new Set(resultado.promociones.map((p) => nombrePromocion(p, campanas)))],
  }
}
