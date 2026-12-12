import { describe, expect, it } from 'vitest'
import { conNombrePromocion, nombrePromocion } from './nombrePromocion'

const ID = '2659be74-0e1c-4c07-a0db-77ed459667c9'
const campanas = [{ campanaId: ID, titulo: 'Entrena sin límites' }]

describe('nombrePromocion (RF-11)', () => {
  it('muestra el título de la campaña en vez del código interno', () => {
    expect(nombrePromocion(`Promoción ${ID}`, campanas)).toBe('Entrena sin límites')
  })

  it('si la campaña no está en la lista, usa un texto genérico y nunca el código', () => {
    expect(nombrePromocion(`Promoción ${ID}`, [])).toBe('Promoción vigente')
  })

  it('no cambia el nombre de un cupón', () => {
    expect(nombrePromocion('Cupón VICTORIA10', campanas)).toBe('Cupón VICTORIA10')
  })

  it('cambia el texto de las líneas y del resumen sin tocar los montos', () => {
    const linea = {
      sku: 'A', cantidad: 2, precioUnitario: 79.9, descuento: 23.98, precioFinal: 135.82,
      promocionAplicada: `Promoción ${ID}`,
    }
    const r = conNombrePromocion({ lineas: { A: linea }, promociones: [`Promoción ${ID}`] }, campanas)

    expect(r.promociones).toEqual(['Entrena sin límites'])
    expect(r.lineas.A).toEqual({ ...linea, promocionAplicada: 'Entrena sin límites' })
  })
})
