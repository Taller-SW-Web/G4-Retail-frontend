// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import ExchangePage from './ExchangePage'
import { registrarCambio, validarBoleta, type CambioRegistrado, type ValidacionCambio } from '../api/cambiosApi'
import { calcularCarrito, type CalculoCarrito } from '../api/carritoApi'
import { ApiError } from '../api/http'
import { useCajaStore } from '../store/caja'
import type { Product } from '../types'

vi.mock('../api/cambiosApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/cambiosApi')>()),
  validarBoleta: vi.fn(),
  registrarCambio: vi.fn(),
}))

vi.mock('../api/carritoApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/carritoApi')>()),
  calcularCarrito: vi.fn(),
}))

const PRECIOS: Record<string, number> = { 'POLTEC-L-AZU': 59.9, 'POLTEC-S-BLA': 59.9, 'TOPDE-M-NEG': 89 }

/** Cálculo del backend (§5.4) con un descuento de promoción opcional. */
const cotizacion = (items: { sku: string; cantidad: number }[], descuentoTotal = 0): CalculoCarrito => {
  const subtotalBruto = items.reduce((suma, i) => suma + PRECIOS[i.sku] * i.cantidad, 0)
  return {
    lineas: [],
    subtotalBruto,
    descuentoTotal,
    totalPagar: subtotalBruto - descuentoTotal,
    baseImponible: 0,
    montoIgv: 0,
    moneda: 'PEN',
    advertencias: [],
  }
}

const CATALOGO: Product[] = [
  {
    id: 'PROD-104',
    name: 'Polo técnico DryFit',
    category: 'Polos',
    price: 59.9,
    stock: 10,
    image: '',
    variants: [
      { sku: 'POLTEC-M-BLA', barcode: '7750000000104', size: 'M', color: 'Blanco', stock: 5, price: 59.9 },
      { sku: 'POLTEC-L-AZU', barcode: '7750000000105', size: 'L', color: 'Azul', stock: 5, price: 59.9 },
      { sku: 'POLTEC-S-BLA', barcode: '7750000000106', size: 'S', color: 'Blanco', stock: 5, price: 59.9 },
    ],
  },
  {
    id: 'PROD-103',
    name: 'Top deportivo',
    category: 'Tops',
    price: 89,
    stock: 10,
    image: '',
    variants: [{ sku: 'TOPDE-M-NEG', barcode: '7750000000103', size: 'M', color: 'Negro', stock: 5, price: 89 }],
  },
]

vi.mock('../api/catalogoApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/catalogoApi')>()),
  listarCatalogo: vi.fn(() => Promise.resolve(CATALOGO)),
}))

vi.mock('../hooks/useEstadoConexion', () => ({ useEstadoConexion: () => true }))

const EN_PLAZO: ValidacionCambio = {
  boletaNumero: 'B001-00000045',
  pedidoId: 'PED-2026-00412',
  fechaEmision: '2026-11-24T15:00:00Z',
  diasTranscurridos: 2,
  plazoDias: 7,
  plazoValido: true,
  items: [
    { sku: 'ZAPVEL-38-NEG', descripcion: 'Zapatilla Velocity 38', precioPagado: 249, cantidadComprada: 1, cantidadDisponibleCambio: 1 },
    { sku: 'POLTEC-M-BLA', descripcion: 'Polo técnico DryFit M blanco', precioPagado: 59.9, cantidadComprada: 2, cantidadDisponibleCambio: 2 },
  ],
}

const REGISTRADO: CambioRegistrado = {
  cambioId: '7c1d',
  numeroConstancia: 'CAMB-2026-000001',
  tipoCambio: 'MISMO_VALOR',
  boletaOrigen: 'B001-00000045',
  montoCredito: 59.9,
  totalNuevo: 59.9,
  diferencia: 0,
  pago: null,
  comprobante: null,
  pedidoId: 'PED-2026-00901',
  estadoInventario: 'CONFIRMADO',
  fechaCambio: '2026-11-26T20:00:00Z',
  devuelto: { sku: 'POLTEC-M-BLA', cantidad: 1, precioUnitario: 59.9 },
  nuevos: [{ sku: 'POLTEC-L-AZU', cantidad: 1, precioUnitario: 59.9 }],
}

beforeEach(() => {
  vi.mocked(calcularCarrito).mockImplementation((p) => Promise.resolve(cotizacion(p.items)))
  useCajaStore.setState({ caja: { estado: 'ABIERTA', turnoId: 'turno-1', terminalPos: 'POS-01' } })
})

afterEach(() => {
  cleanup()
  vi.mocked(validarBoleta).mockReset()
  vi.mocked(registrarCambio).mockReset()
  useCajaStore.setState({ caja: null })
})

function abrir() {
  render(
    <MemoryRouter>
      <ExchangePage />
    </MemoryRouter>,
  )
}

function consultar(boleta: string) {
  fireEvent.change(screen.getByLabelText('Número de boleta'), { target: { value: boleta } })
  fireEvent.click(screen.getByRole('button', { name: 'Validar boleta' }))
}

/** Abre el cambio de la fila `indice` y aprueba la inspección de un cambio de talla. */
async function inspeccionarFila(indice: number) {
  vi.mocked(validarBoleta).mockResolvedValue(EN_PLAZO)
  abrir()
  consultar('B001-00000045')
  const botones = await screen.findAllByRole('button', { name: /Cambiar/ })
  fireEvent.click(botones[indice])
  fireEvent.click(screen.getByLabelText('Cambio de talla'))
  fireEvent.click(screen.getByLabelText('Etiquetas colgantes originales intactas'))
  fireEvent.click(screen.getByLabelText('Prenda limpia y sin signos de uso'))
}

async function agregarPrenda(codigo: string) {
  fireEvent.change(screen.getByLabelText('Prenda nueva'), { target: { value: codigo } })
  fireEvent.click(screen.getByRole('button', { name: /Agregar/ }))
  await screen.findByLabelText('Resumen del cambio')
}

describe('Cambio directo de prenda (F9)', () => {
  it('RF-23: una boleta en plazo muestra la etiqueta verde con el día del plazo', async () => {
    vi.mocked(validarBoleta).mockResolvedValue(EN_PLAZO)
    abrir()

    consultar('b001-00000045')

    expect(await screen.findByText('Válido para cambio (día 2 de 7)')).toBeTruthy()
    expect(validarBoleta).toHaveBeenCalledWith('b001-00000045')
  })

  it('RF-23: una boleta vencida bloquea la selección de prendas', async () => {
    vi.mocked(validarBoleta).mockResolvedValue({ ...EN_PLAZO, diasTranscurridos: 20, plazoValido: false })
    abrir()

    consultar('B001-00000045')

    expect(await screen.findByText('Plazo expirado (20 días)')).toBeTruthy()
    screen.getAllByRole('button', { name: /Cambiar/ }).forEach((b) => expect(b.hasAttribute('disabled')).toBe(true))
  })

  it('sin turno de caja abierto avisa y no deja empezar el cambio', async () => {
    useCajaStore.setState({ caja: { estado: 'CERRADA' } })
    vi.mocked(validarBoleta).mockResolvedValue(EN_PLAZO)
    abrir()

    consultar('B001-00000045')

    expect(await screen.findByText('Abre el turno de caja antes de registrar un cambio.')).toBeTruthy()
    screen.getAllByRole('button', { name: /Cambiar/ }).forEach((b) => expect(b.hasAttribute('disabled')).toBe(true))
  })

  it('RF-24: sin el checklist crítico no se eligen prendas nuevas', async () => {
    vi.mocked(validarBoleta).mockResolvedValue(EN_PLAZO)
    abrir()
    consultar('B001-00000045')
    fireEvent.click((await screen.findAllByRole('button', { name: /Cambiar/ }))[1])

    expect(screen.queryByLabelText('Prenda nueva')).toBeNull()
    expect(screen.getByRole('button', { name: 'Confirmar cambio' }).hasAttribute('disabled')).toBe(true)
  })

  it('mismo modelo en otra talla: mismo valor, sin cobro, y se imprime la constancia', async () => {
    vi.mocked(registrarCambio).mockResolvedValue(REGISTRADO)
    await inspeccionarFila(1)

    await agregarPrenda('POLTEC-L-AZU')

    expect(screen.getByText('Mismo valor · sin cobro')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar cambio' }))

    expect(await screen.findByLabelText('Constancia CAMB-2026-000001')).toBeTruthy()
    const [cambio, clave] = vi.mocked(registrarCambio).mock.calls[0]
    expect(cambio).toMatchObject({
      boletaNumero: 'B001-00000045',
      turnoId: 'turno-1',
      terminalPos: 'POS-01',
      devuelto: { sku: 'POLTEC-M-BLA', cantidad: 1 },
      nuevos: [{ sku: 'POLTEC-L-AZU', cantidad: 1 }],
      pagoDiferencia: null,
      comprobante: null,
    })
    expect(clave).toMatch(/^[0-9a-f-]{36}$/)

    fireEvent.click(screen.getByText('Cerrar', { selector: 'button' }))
    await waitFor(() => expect(screen.getByText(/1 de 2 disponibles para cambio/)).toBeTruthy())
  })

  it('mayor valor: muestra la diferencia y exige cobrarla antes de confirmar', async () => {
    vi.mocked(registrarCambio).mockResolvedValue({
      ...REGISTRADO,
      tipoCambio: 'MAYOR_VALOR',
      totalNuevo: 89,
      diferencia: 29.1,
      pago: { medioPago: 'EFECTIVO', montoRecibido: 30, vuelto: 0.9 },
      comprobante: { tipo: 'BOLETA', serie: 'B001', correlativo: '00000099', total: 89, fechaEmision: '2026-11-26T20:00:00Z' },
    })
    await inspeccionarFila(1)

    await agregarPrenda('TOPDE-M-NEG')

    const resumen = screen.getByLabelText('Resumen del cambio')
    expect(within(resumen).getByText('S/ 29.10')).toBeTruthy()
    const confirmar = () => screen.getByRole('button', { name: /Cobrar S\/ 29.10/ })
    expect(confirmar().hasAttribute('disabled')).toBe(true)

    fireEvent.change(screen.getByLabelText('Monto recibido'), { target: { value: '30' } })
    expect(confirmar().hasAttribute('disabled')).toBe(false)
    fireEvent.click(confirmar())

    expect(await screen.findByText('B001-00000099')).toBeTruthy()
    expect(vi.mocked(registrarCambio).mock.calls[0][0]).toMatchObject({
      pagoDiferencia: { medioPago: 'EFECTIVO', montoRecibidoEfectivo: 30 },
      comprobante: { tipo: 'BOLETA' },
    })
  })

  it('con una promoción vigente cobra la diferencia que calcula el backend, no la de lista', async () => {
    vi.mocked(calcularCarrito).mockImplementation((p) => Promise.resolve(cotizacion(p.items, 13.35)))
    vi.mocked(registrarCambio).mockResolvedValue(REGISTRADO)
    await inspeccionarFila(1)

    await agregarPrenda('TOPDE-M-NEG')

    expect(screen.getByText(/S\/ 13.35 de descuento por promoción/)).toBeTruthy()
    fireEvent.click(screen.getByLabelText('Tarjeta'))
    fireEvent.change(screen.getByLabelText('Referencia del voucher'), { target: { value: 'OP-1234' } })
    fireEvent.click(screen.getByRole('button', { name: /Cobrar S\/ 15.75/ }))

    await waitFor(() => expect(registrarCambio).toHaveBeenCalled())
    expect(vi.mocked(registrarCambio).mock.calls[0][0].pagoDiferencia).toEqual({
      medioPago: 'TARJETA_POS',
      montoTarjeta: 15.75,
      referenciaOperacion: 'OP-1234',
    })
  })

  it('si no se puede cotizar, no deja confirmar y permite reintentar', async () => {
    vi.mocked(calcularCarrito).mockRejectedValueOnce(new ApiError(503, { detail: 'Productos no responde' }))
    await inspeccionarFila(1)
    fireEvent.change(screen.getByLabelText('Prenda nueva'), { target: { value: 'TOPDE-M-NEG' } })
    fireEvent.click(screen.getByRole('button', { name: /Agregar/ }))

    expect(await screen.findByText(/Productos no responde/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Confirmar cambio' }).hasAttribute('disabled')).toBe(true)

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByRole('button', { name: /Cobrar S\/ 29.10/ })).toBeTruthy()
  })

  it('menor valor: se bloquea porque no hay vales ni devolución de dinero', async () => {
    await inspeccionarFila(0)

    await agregarPrenda('POLTEC-S-BLA')

    expect(screen.getByText('Cambio de menor valor')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Confirmar cambio' }).hasAttribute('disabled')).toBe(true)
    expect(registrarCambio).not.toHaveBeenCalled()
  })

  it('avisa si el código leído no corresponde a ninguna prenda', async () => {
    await inspeccionarFila(1)

    fireEvent.change(screen.getByLabelText('Prenda nueva'), { target: { value: 'NO-EXISTE' } })
    fireEvent.click(screen.getByRole('button', { name: /Agregar/ }))

    expect(screen.getByText('No hay una prenda con el código NO-EXISTE.')).toBeTruthy()
  })

  describe('heurística S11', () => {
    it('9.2: una factura recibe un mensaje propio y no se consulta', async () => {
      abrir()

      consultar('F001-00000045')

      expect(await screen.findByText(/Las facturas no se cambian en mostrador/)).toBeTruthy()
      expect(validarBoleta).not.toHaveBeenCalledWith('F001-00000045')
      expect(screen.getByText('Boleta de la compra')).toBeTruthy()
    })

    it('9.4: el motivo no viene elegido y sin motivo el checklist está deshabilitado', async () => {
      vi.mocked(validarBoleta).mockResolvedValue(EN_PLAZO)
      abrir()
      consultar('B001-00000045')
      fireEvent.click((await screen.findAllByRole('button', { name: /Cambiar/ }))[1])

      screen.getAllByRole('radio').forEach((r) => expect((r as HTMLInputElement).checked).toBe(false))
      expect((screen.getByLabelText('Etiquetas colgantes originales intactas') as HTMLInputElement).disabled).toBe(true)
      expect(screen.getByText('Elige el motivo del cambio para revisar la prenda.')).toBeTruthy()

      fireEvent.click(screen.getByLabelText('Falla de fábrica'))
      expect(screen.getByText('Caso de garantía')).toBeTruthy()
    })

    it('9.5: cada condición del checklist dice si es obligatoria u opcional', async () => {
      await inspeccionarFila(1)

      expect(screen.getAllByText('(obligatorio)')).toHaveLength(2)
      expect(screen.getAllByText('(opcional)')).toHaveLength(1)
      // Las dos obligatorias bastan para seguir: el empaque no bloquea.
      expect(screen.getByLabelText('Prenda nueva')).toBeTruthy()
    })

    it('9.6: el motivo muestra el foco del teclado', async () => {
      vi.mocked(validarBoleta).mockResolvedValue(EN_PLAZO)
      abrir()
      consultar('B001-00000045')
      fireEvent.click((await screen.findAllByRole('button', { name: /Cambiar/ }))[1])

      expect(screen.getByLabelText('Cambio de talla').closest('label')?.className).toContain('focus-within:ring-2')
    })
  })
})
