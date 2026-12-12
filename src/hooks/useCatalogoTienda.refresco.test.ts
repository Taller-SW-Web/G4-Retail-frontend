// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { act, cleanup, renderHook } from '@testing-library/react'
import { listarCatalogo } from '../api/catalogoApi'
import type { Product } from '../types'
import { REFRESCO_CATALOGO_MS, useCatalogoTienda } from './useCatalogoTienda'

vi.mock('../api/catalogoApi', () => ({ listarCatalogo: vi.fn() }))
vi.mock('../lib/catalog', () => ({ lineasVendibles: () => [] }))
vi.mock('../lib/offlineStorage', () => ({ guardarCatalogoCache: vi.fn(), obtenerCatalogoCache: vi.fn() }))

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

it('muestra el precio que cambió G6 sin recargar, y si un refresco falla conserva el último', async () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
  const catalogo = (price: number) => [{ id: 'A', price, stock: 1 } as Product]
  vi.mocked(listarCatalogo).mockResolvedValueOnce(catalogo(100))
  const { result } = renderHook(() => useCatalogoTienda(true))
  await act(async () => undefined)
  expect(result.current[0]?.price).toBe(100)

  vi.mocked(listarCatalogo).mockResolvedValueOnce(catalogo(80))
  await act(async () => void vi.advanceTimersByTime(REFRESCO_CATALOGO_MS))
  expect(result.current[0]?.price).toBe(80)

  vi.mocked(listarCatalogo).mockRejectedValueOnce(new Error('G6 no responde'))
  await act(async () => void vi.advanceTimersByTime(REFRESCO_CATALOGO_MS))
  expect(result.current[0]?.price).toBe(80)
})
