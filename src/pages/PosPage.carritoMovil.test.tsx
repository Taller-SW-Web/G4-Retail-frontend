// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { products } from '../data/products'
import { useCartStore } from '../store/cart'
import PosPage from './PosPage'

vi.mock('../hooks/useTurnoVigente', () => ({ useTurnoVigente: () => {} }))
vi.mock('../hooks/useCampanasVigentes', () => ({ useCampanasVigentes: () => [] }))
vi.mock('../components/organisms/control/ControlTowerMenu', () => ({ default: () => null }))

afterEach(() => {
  cleanup()
  useCartStore.setState({ items: [], cliente: null, cupon: '', carritosEnEspera: [] })
})

const abrir = () => {
  const producto = { ...products[0], stock: 5 }
  useCartStore.setState({ items: [{ product: producto, quantity: 2 }] })
  render(
    <MemoryRouter>
      <PosPage
        products={products}
        cart={useCartStore.getState().items}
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
  const barra = screen.getByRole('button', { name: /Ver carrito \(2\)/ })
  barra.focus()
  fireEvent.click(barra)
  return barra
}

const panel = () => screen.queryByRole('dialog', { name: 'Carrito de venta' })

describe('Carrito en pantallas angostas (F4 · UI §3.1)', () => {
  it('la barra fija abre el panel y "Cerrar carrito" lo cierra y devuelve el foco', () => {
    const barra = abrir()
    expect(panel()).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar carrito' }))
    expect(panel()).toBeNull()
    expect(document.activeElement).toBe(barra)
  })

  it('se cierra tocando fuera del panel', () => {
    abrir()
    fireEvent.mouseDown(panel()!)
    expect(panel()).toBeNull()
  })

  it('Escape cierra primero el diálogo de encima y después el panel', () => {
    abrir()
    fireEvent.click(screen.getByRole('button', { name: /^Vaciar$/ }))
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(panel()).toBeTruthy()
    expect(screen.queryByRole('dialog', { name: 'Vaciar Carrito' })).toBeNull()

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(panel()).toBeNull()
  })

  it('al proceder al cobro se cierra el panel', async () => {
    abrir()
    const cobrar = screen.getByRole('button', { name: /Proceder al Cobro/ })
    await vi.waitFor(() => expect(cobrar).toHaveProperty('disabled', false))
    fireEvent.click(cobrar)
    expect(panel()).toBeNull()
  })
})
