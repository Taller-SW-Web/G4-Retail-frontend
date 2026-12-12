// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { act, cleanup, render } from '@testing-library/react'
import App from './App'
import { useCartStore } from './store/cart'

const CLAVE = 'inka-retail-cart'

afterEach(() => {
  cleanup()
  useCartStore.setState({ items: [] })
  window.localStorage.clear()
  vi.unstubAllGlobals()
})

it('recargar la página no borra la venta guardada, y vaciar el carrito sí (RF-10)', () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('sin red')))
  const guardado = JSON.stringify([{ productId: 'ADI-ENT22-AZU-M', quantity: 2 }])
  window.localStorage.setItem(CLAVE, guardado)

  render(<App />)
  expect(window.localStorage.getItem(CLAVE)).toBe(guardado)

  act(() => useCartStore.getState().vaciarCarrito())
  expect(window.localStorage.getItem(CLAVE)).toBe('[]')
})
