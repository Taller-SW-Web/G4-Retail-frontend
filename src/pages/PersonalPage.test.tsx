// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/http'
import { cambiarPerfil, listarPersonal, type PersonaTienda } from '../api/personalApi'
import PersonalPage from './PersonalPage'

vi.mock('../api/personalApi', () => ({ listarPersonal: vi.fn(), cambiarPerfil: vi.fn() }))

afterEach(() => {
  cleanup()
  vi.resetAllMocks()
})

const persona = (codigoVendedor: string, perfilTienda: PersonaTienda['perfilTienda'], propio = false): PersonaTienda => ({
  personalId: `id-${codigoVendedor}`,
  codigoVendedor,
  perfilTienda,
  registradoEn: '2026-12-12T09:30:00Z',
  propio,
})

const renderizar = () => render(<MemoryRouter><PersonalPage /></MemoryRouter>)
const fila = async (codigo: string) => within((await screen.findByText(codigo)).closest('tr')!)

describe('PersonalPage (F1 · RF-02)', () => {
  it('el supervisor nombra supervisor a un vendedor después de confirmar', async () => {
    vi.mocked(listarPersonal).mockResolvedValue([persona('VEN-A1B2C3', 'VENDEDOR'), persona('VEN-002', 'SUPERVISOR', true)])
    vi.mocked(cambiarPerfil).mockResolvedValue(persona('VEN-A1B2C3', 'SUPERVISOR'))
    renderizar()

    fireEvent.click((await fila('VEN-A1B2C3')).getByRole('button', { name: 'Hacer supervisor' }))
    expect(cambiarPerfil).not.toHaveBeenCalled()
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Hacer supervisor' }))

    expect(await screen.findByText(/VEN-A1B2C3 ahora es supervisor/)).toBeTruthy()
    expect(cambiarPerfil).toHaveBeenCalledWith('id-VEN-A1B2C3', 'SUPERVISOR')
    expect((await fila('VEN-A1B2C3')).getByRole('button', { name: 'Volver a vendedor' })).toBeTruthy()
  })

  it('cancelar no cambia nada; confirmar regresa a vendedor', async () => {
    vi.mocked(listarPersonal).mockResolvedValue([persona('SUP-001', 'SUPERVISOR')])
    vi.mocked(cambiarPerfil).mockResolvedValue(persona('SUP-001', 'VENDEDOR'))
    renderizar()

    fireEvent.click((await fila('SUP-001')).getByRole('button', { name: 'Volver a vendedor' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(cambiarPerfil).not.toHaveBeenCalled()

    fireEvent.click((await fila('SUP-001')).getByRole('button', { name: 'Volver a vendedor' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Volver a vendedor' }))
    expect(await screen.findByText(/SUP-001 ahora es vendedor/)).toBeTruthy()
    expect(cambiarPerfil).toHaveBeenCalledWith('id-SUP-001', 'VENDEDOR')
  })

  it('no ofrece cambiar el perfil propio', async () => {
    vi.mocked(listarPersonal).mockResolvedValue([persona('VEN-002', 'SUPERVISOR', true)])
    renderizar()

    const propia = await fila('VEN-002')
    expect(propia.getByText('Tú')).toBeTruthy()
    expect(propia.queryByRole('button')).toBeNull()
  })

  it('si el servidor rechaza el cambio, muestra el motivo y conserva el perfil', async () => {
    vi.mocked(listarPersonal).mockResolvedValue([persona('VEN-001', 'VENDEDOR')])
    vi.mocked(cambiarPerfil).mockRejectedValue(
      new ApiError(403, { code: 'ROL_NO_PERMITIDO', detail: 'Solo un supervisor puede gestionar al personal' }),
    )
    renderizar()

    fireEvent.click((await fila('VEN-001')).getByRole('button', { name: 'Hacer supervisor' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Hacer supervisor' }))

    expect(await screen.findByText('Solo un supervisor puede gestionar al personal')).toBeTruthy()
    expect((await fila('VEN-001')).getByRole('button', { name: 'Hacer supervisor' })).toBeTruthy()
  })

  it('si la lista no carga, lo dice y deja reintentar', async () => {
    vi.mocked(listarPersonal).mockRejectedValueOnce(new Error('Sin conexión')).mockResolvedValue([persona('VEN-001', 'VENDEDOR')])
    renderizar()

    expect(await screen.findByText('Sin conexión')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Actualizar' }))
    expect(await screen.findByText('VEN-001')).toBeTruthy()
  })
})
