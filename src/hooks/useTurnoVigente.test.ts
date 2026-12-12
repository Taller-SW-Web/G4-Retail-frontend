// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, cleanup, renderHook } from '@testing-library/react'
import { turnoActual } from '../api/caja'
import { useCajaStore } from '../store/caja'
import { REVISION_TURNO_MS, useTurnoVigente } from './useTurnoVigente'

vi.mock('../api/caja', () => ({ turnoActual: vi.fn() }))

const ABIERTO = { estado: 'ABIERTA' as const, turnoId: 't-1', terminalPos: 'POS-01' }
const estado = () => useCajaStore.getState().caja?.estado

beforeEach(() => {
  vi.useFakeTimers()
  useCajaStore.getState().reiniciar()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.mocked(turnoActual).mockReset()
})

it('muestra el turno que abre o cierra otra persona de la tienda (RF-20)', async () => {
  vi.mocked(turnoActual).mockResolvedValue({ estado: 'CERRADA' })
  renderHook(() => useTurnoVigente())
  await act(() => vi.advanceTimersByTimeAsync(0))
  expect(estado()).toBe('CERRADA')

  vi.mocked(turnoActual).mockResolvedValue(ABIERTO)
  await act(() => vi.advanceTimersByTimeAsync(REVISION_TURNO_MS))
  expect(estado()).toBe('ABIERTA')
})

it('una consulta fallida no da la caja por cerrada, y reintenta si no sabe nada', async () => {
  vi.mocked(turnoActual).mockRejectedValueOnce(new Error('sin red')).mockResolvedValueOnce(ABIERTO)
  renderHook(() => useTurnoVigente())
  await act(() => vi.advanceTimersByTimeAsync(0))
  expect(estado()).toBeUndefined()

  await act(() => vi.advanceTimersByTimeAsync(5_000))
  expect(estado()).toBe('ABIERTA')

  vi.mocked(turnoActual).mockRejectedValueOnce(new Error('sin red'))
  await act(() => vi.advanceTimersByTimeAsync(REVISION_TURNO_MS))
  expect(estado()).toBe('ABIERTA')
})

it('con un cobro en curso no cambia el turno de la pantalla', async () => {
  useCajaStore.getState().setCaja(ABIERTO)
  vi.mocked(turnoActual).mockResolvedValue({ estado: 'CERRADA' })
  renderHook(() => useTurnoVigente(true))
  await act(() => vi.advanceTimersByTimeAsync(REVISION_TURNO_MS))
  expect(estado()).toBe('ABIERTA')
})
