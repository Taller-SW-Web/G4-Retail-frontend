// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { turnoActual } from '../api/caja'
import { products } from '../data/products'
import { useAuthStore } from '../store/authStore'
import { useCajaStore } from '../store/caja'
import PosPage from './PosPage'

vi.mock('../api/caja', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/caja')>()),
  turnoActual: vi.fn(),
}))
vi.mock('../api/inventarioApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/inventarioApi')>()),
  listarCuarentena: vi.fn().mockResolvedValue([]),
}))
vi.mock('../hooks/useCampanasVigentes', () => ({ useCampanasVigentes: () => [] }))
vi.mock('../components/organisms/control/ControlTowerMenu', () => ({ default: () => null }))

beforeEach(() => {
  // El modal de apertura solo se muestra con un vendedor en sesión.
  useAuthStore.setState({
    perfil: { usuarioId: 'u-1', codigoVendedor: 'VEN-002', rol: 'VENDEDOR' },
  } as unknown as Partial<ReturnType<typeof useAuthStore.getState>>)
})

afterEach(() => {
  cleanup()
  vi.mocked(turnoActual).mockReset()
  useCajaStore.getState().reiniciar()
})

const renderizar = () =>
  render(
    <MemoryRouter>
      <PosPage
        products={products}
        catalog={products}
        cart={[]}
        addToCart={() => {}}
        increaseQuantity={() => {}}
        decreaseQuantity={() => {}}
        removeFromCart={() => {}}
        subtotal={0}
        search=""
        onSearchChange={() => {}}
        category="Todas"
        categories={[]}
        onCategoryChange={() => {}}
      />
    </MemoryRouter>,
  )

const APERTURA = 'Apertura de Turno de Caja'

describe('PosPage y el turno de caja (F8 · RF-20)', () => {
  it('mientras consulta el turno no pide abrir caja ni la da por cerrada', async () => {
    vi.mocked(turnoActual).mockReturnValue(new Promise(() => {}))
    renderizar()

    expect(screen.getByText('Consultando caja…')).toBeTruthy()
    expect(screen.queryByText('Caja cerrada')).toBeNull()
    expect(screen.queryByText(APERTURA)).toBeNull()
  })

  it('RF-20: sin turno abierto bloquea el POS con el modal de apertura', async () => {
    vi.mocked(turnoActual).mockResolvedValue({ estado: 'CERRADA' })
    renderizar()

    await waitFor(() => expect(screen.getByText(APERTURA)).toBeTruthy())
    expect(screen.getByText('Caja cerrada')).toBeTruthy()
  })

  it('con el turno abierto no muestra el modal de apertura', async () => {
    vi.mocked(turnoActual).mockResolvedValue({
      estado: 'ABIERTA',
      turnoId: 'turno-1',
      terminalPos: 'POS-01',
      fechaHoraApertura: '2026-12-10T10:29:17Z',
    })
    renderizar()

    await waitFor(() => expect(screen.getByText('Caja abierta')).toBeTruthy())
    expect(screen.queryByText(APERTURA)).toBeNull()
  })
})
