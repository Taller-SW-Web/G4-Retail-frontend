// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import LoginPage from './LoginPage'

const config = vi.hoisted(() => ({
  authMock: false,
  url: 'https://g7-seguridad-spa.onrender.com/recuperar-contrasena?canal=RETAIL' as string | null,
}))

vi.mock('../api/seguridad', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/seguridad')>()),
  get USAR_AUTH_MOCK() {
    return config.authMock
  },
  get URL_RECUPERACION() {
    return config.url
  },
}))

afterEach(() => {
  cleanup()
  config.authMock = false
  config.url = 'https://g7-seguridad-spa.onrender.com/recuperar-contrasena?canal=RETAIL'
})

describe('LoginPage: «¿Olvidaste tu contraseña?» (F1 · RF-01, recuperación delegada a G7)', () => {
  it('con Seguridad real abre en otra pestaña la recuperación de G7 con canal RETAIL', () => {
    render(<LoginPage onLogin={vi.fn()} />)

    const enlace = screen.getByRole('link', { name: /olvidaste tu contraseña/i })
    expect(enlace.getAttribute('href')).toBe(
      'https://g7-seguridad-spa.onrender.com/recuperar-contrasena?canal=RETAIL',
    )
    expect(enlace.getAttribute('target')).toBe('_blank')
    expect(enlace.getAttribute('rel')).toContain('noopener')
    expect(enlace.getAttribute('rel')).toContain('noreferrer')
  })

  it('en el modo simulado no lo muestra: las cuentas semilla no existen en G7', () => {
    config.authMock = true
    render(<LoginPage onLogin={vi.fn()} />)

    expect(screen.queryByRole('link', { name: /olvidaste tu contraseña/i })).toBeNull()
  })

  it('con una URL configurada inválida no lo muestra', () => {
    config.url = null
    render(<LoginPage onLogin={vi.fn()} />)

    expect(screen.queryByRole('link', { name: /olvidaste tu contraseña/i })).toBeNull()
  })
})
