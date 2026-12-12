// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, cleanup, renderHook } from '@testing-library/react'
import { consultarSalud } from '../api/http'
import { useEstadoConexion } from './useEstadoConexion'

vi.mock('../api/http', () => ({ USA_MOCKS: false, consultarSalud: vi.fn() }))

/** El sondeo no responde: solo termina cuando vence su tiempo. */
const colgado = (senal: AbortSignal) =>
  new Promise<boolean>((_, rechazar) => senal.addEventListener('abort', () => rechazar(new Error('abortado'))))

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

it('un sondeo lento no pasa a contingencia; dos seguidos sí, y vuelve solo (RF-26)', async () => {
  vi.mocked(consultarSalud).mockImplementation(colgado)
  const { result } = renderHook(() => useEstadoConexion())

  await act(() => vi.advanceTimersByTimeAsync(6_000))
  expect(result.current).toBe(true)

  await act(() => vi.advanceTimersByTimeAsync(15_000))
  expect(result.current).toBe(false)

  vi.mocked(consultarSalud).mockResolvedValue(true)
  await act(() => vi.advanceTimersByTimeAsync(15_000))
  expect(result.current).toBe(true)
})

it('perder la red pasa a contingencia al instante (RF-26)', async () => {
  vi.mocked(consultarSalud).mockResolvedValue(true)
  const { result } = renderHook(() => useEstadoConexion())
  await act(async () => void window.dispatchEvent(new Event('offline')))
  expect(result.current).toBe(false)
})
