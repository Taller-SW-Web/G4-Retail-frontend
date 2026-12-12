// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { ApiError } from '../api/http'
import { iniciarSesion, obtenerPerfil, solicitarCodigo, verificarCodigo, type Perfil } from '../api/seguridad'
import { useAuthStore } from '../store/authStore'
import LoginPage from './LoginPage'

vi.mock('../api/seguridad', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/seguridad')>()),
  USAR_AUTH_MOCK: false,
  iniciarSesion: vi.fn(),
  solicitarCodigo: vi.fn(),
  verificarCodigo: vi.fn(),
  obtenerPerfil: vi.fn(),
}))

const inicial = useAuthStore.getState()

afterEach(() => {
  cleanup()
  useAuthStore.setState(inicial, true)
  window.localStorage.clear()
  vi.resetAllMocks()
})

async function llegarAlCodigo(onLogin = vi.fn()) {
  vi.mocked(iniciarSesion).mockResolvedValue({ mfaRequerido: true, challengeToken: 'chg_1' })
  vi.mocked(solicitarCodigo).mockResolvedValue('v****r@tienda.pe')
  render(<LoginPage onLogin={onLogin} />)
  fireEvent.change(screen.getByLabelText(/correo/i), { target: { value: 'v@tienda.pe' } })
  fireEvent.change(screen.getByLabelText(/contraseña/i), { target: { value: 'clave' } })
  fireEvent.click(screen.getByRole('button', { name: /entrar al mostrador/i }))
  return (await screen.findByLabelText(/código de verificación/i)) as HTMLInputElement
}

describe('LoginPage con segundo factor (F1 · RF-01)', () => {
  it('pide el código que G7 envió al correo y abre la sesión si es correcto', async () => {
    const onLogin = vi.fn()
    const campo = await llegarAlCodigo(onLogin)
    expect(screen.getByText(/v\*\*\*\*r@tienda\.pe/)).toBeTruthy()
    vi.mocked(verificarCodigo).mockResolvedValue({ accessToken: 'a.e30.c', refreshToken: 'r', tokenType: 'Bearer', expiresIn: 900 })
    vi.mocked(obtenerPerfil).mockResolvedValue({ codigoVendedor: 'VEN-101', perfilTienda: 'VENDEDOR', activo: true } as Perfil)

    fireEvent.change(campo, { target: { value: '483920' } })
    fireEvent.click(screen.getByRole('button', { name: /confirmar código/i }))

    await waitFor(() => expect(onLogin).toHaveBeenCalled())
    expect(verificarCodigo).toHaveBeenCalledWith('chg_1', '483920')
  })

  it('con un código equivocado avisa y deja volver a intentarlo', async () => {
    const campo = await llegarAlCodigo()
    vi.mocked(verificarCodigo).mockRejectedValue(new ApiError(401, { code: 'CODIGO_INVALIDO' }))

    fireEvent.change(campo, { target: { value: '111111' } })
    fireEvent.click(screen.getByRole('button', { name: /confirmar código/i }))

    expect((await screen.findByRole('alert')).textContent).toMatch(/código no es correcto/i)
    expect(screen.getByLabelText(/código de verificación/i)).toBeTruthy()
  })

  it('deja pedir otro código', async () => {
    await llegarAlCodigo()
    fireEvent.click(screen.getByRole('button', { name: /enviar otro código/i }))
    await waitFor(() => expect(solicitarCodigo).toHaveBeenCalledTimes(2))
    expect(screen.getByLabelText(/código de verificación/i)).toBeTruthy()
  })

  it('con la verificación vencida vuelve a pedir la contraseña', async () => {
    await llegarAlCodigo()
    vi.mocked(solicitarCodigo).mockRejectedValue(new ApiError(401, { code: 'TOKEN_INVALIDO' }))
    fireEvent.click(screen.getByRole('button', { name: /enviar otro código/i }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/vuelve a escribir tu contraseña/i)
    expect(screen.getByLabelText(/contraseña/i)).toBeTruthy()
  })

  it('permite volver y usar otra cuenta', async () => {
    await llegarAlCodigo()
    fireEvent.click(screen.getByRole('button', { name: /usar otra cuenta/i }))
    expect(screen.getByLabelText(/contraseña/i)).toBeTruthy()
  })
})
