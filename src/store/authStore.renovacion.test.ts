// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api, definirToken } from '../api/http'
import { mantenerSesionViva, useAuthStore } from './authStore'

vi.mock('../api/mock/seguridad', () => ({ loginSimulado: vi.fn() }))

/** F1 · RF-03: el token de G7 dura 15 minutos y el turno del vendedor, horas. */

const PERFIL = {
  usuarioId: 'b9e222a5-cf86-4c95-9611-891886160821',
  codigoVendedor: 'VEN-002',
  perfilTienda: 'VENDEDOR' as const,
  tiendaId: 'TIENDA-MIRAFLORES',
  activo: true,
}

function token(segundos: number, marca: string): string {
  const b64 = (valor: unknown) => btoa(JSON.stringify(valor)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  return `${b64({ alg: 'RS256' })}.${b64({ sub: PERFIL.usuarioId, exp: Math.floor(Date.now() / 1000) + segundos, marca })}.firma`
}

const json = (estado: number, cuerpo: unknown) =>
  new Response(JSON.stringify(cuerpo), { status: estado, headers: { 'Content-Type': 'application/json' } })

const inicial = useAuthStore.getState()
const fetchFalso = vi.fn<typeof fetch>()
const llamadas = (ruta: string) => fetchFalso.mock.calls.filter(([url]) => String(url).includes(ruta))

let viejo: string
let nuevo: string

beforeEach(() => {
  viejo = token(60, 'viejo')
  nuevo = token(900, 'nuevo')
  vi.stubGlobal('fetch', fetchFalso)
  window.localStorage.setItem('retail.token', viejo)
  window.localStorage.setItem('retail.refresco', 'refresco-1')
  useAuthStore.setState({ token: viejo, refresco: 'refresco-1', perfil: PERFIL })
  definirToken(viejo)
})

afterEach(() => {
  useAuthStore.setState(inicial, true)
  window.localStorage.clear()
  fetchFalso.mockReset()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('renovación de la sesión', () => {
  it('si el backend responde 401, renueva y repite la venta con la misma clave de idempotencia', async () => {
    fetchFalso.mockImplementation(async (url, opciones) => {
      if (String(url).endsWith('/auth/refresh')) {
        return json(200, { accessToken: nuevo, refreshToken: 'refresco-2', tokenType: 'Bearer', expiresIn: 900 })
      }
      const cabeceras = opciones?.headers as Record<string, string>
      return cabeceras.Authorization === `Bearer ${nuevo}` ? json(201, { pedido: 'PED-1' }) : json(401, {})
    })

    const venta = await api.post('/api/v1/retail/ventas', { total: 1 }, { 'Idempotency-Key': 'clave-1' })

    expect(venta).toEqual({ pedido: 'PED-1' })
    const claves = llamadas('/ventas').map(([, o]) => (o?.headers as Record<string, string>)['Idempotency-Key'])
    expect(claves).toEqual(['clave-1', 'clave-1'])
    expect(window.localStorage.getItem('retail.refresco')).toBe('refresco-2')
    expect(useAuthStore.getState().autenticado()).toBe(true)
  })

  it('varias peticiones con 401 a la vez gastan un solo refresco', async () => {
    fetchFalso.mockImplementation(async (url, opciones) => {
      if (String(url).endsWith('/auth/refresh')) {
        return json(200, { accessToken: nuevo, refreshToken: 'refresco-2', tokenType: 'Bearer', expiresIn: 900 })
      }
      const cabeceras = opciones?.headers as Record<string, string>
      return cabeceras.Authorization === `Bearer ${nuevo}` ? json(200, {}) : json(401, {})
    })

    await Promise.all([api.get('/a'), api.get('/b'), api.get('/c')])

    expect(llamadas('/auth/refresh')).toHaveLength(1)
  })

  it('si G7 rechaza el refresco, cierra la sesión', async () => {
    fetchFalso.mockImplementation(async () => json(401, { code: 'REFRESCO_INVALIDO' }))

    await expect(api.get('/api/v1/retail/catalogo')).rejects.toMatchObject({ status: 401 })

    expect(useAuthStore.getState().autenticado()).toBe(false)
    expect(window.localStorage.getItem('retail.refresco')).toBeNull()
  })

  it('si G7 no responde, conserva la sesión y deja reintentar', async () => {
    fetchFalso.mockImplementation(async (url) => {
      if (String(url).endsWith('/auth/refresh')) throw new TypeError('sin red')
      return json(401, {})
    })

    await expect(api.get('/api/v1/retail/catalogo')).rejects.toMatchObject({
      status: 503,
      codigo: 'SEGURIDAD_NO_DISPONIBLE',
    })

    expect(useAuthStore.getState().autenticado()).toBe(true)
    expect(window.localStorage.getItem('retail.refresco')).toBe('refresco-1')
  })

  it('un token vencido no saca al vendedor de la pantalla mientras se pueda renovar', () => {
    useAuthStore.setState({ token: token(-30, 'vencido') })
    expect(useAuthStore.getState().autenticado()).toBe(true)
    useAuthStore.setState({ refresco: null })
    expect(useAuthStore.getState().autenticado()).toBe(false)
  })

  it('renueva antes de que el token venza, sin esperar a una petición', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    fetchFalso.mockResolvedValue(
      json(200, { accessToken: nuevo, refreshToken: 'refresco-2', tokenType: 'Bearer', expiresIn: 900 }),
    )
    const detener = mantenerSesionViva()

    vi.advanceTimersByTime(20_000)
    await vi.waitFor(() => expect(useAuthStore.getState().token).toBe(nuevo))

    detener()
  })

  it('si otra pestaña ya renovó, usa ese token en vez de gastar el refresco', async () => {
    window.localStorage.setItem('retail.token', nuevo)
    window.localStorage.setItem('retail.refresco', 'refresco-2')

    expect(await useAuthStore.getState().renovar()).toBe('renovada')

    expect(fetchFalso).not.toHaveBeenCalled()
    expect(useAuthStore.getState().refresco).toBe('refresco-2')
  })

  it('al recargar con el token vencido, renueva y recupera la sesión', async () => {
    window.localStorage.setItem('retail.token', token(-30, 'vencido'))
    useAuthStore.setState({ token: null, refresco: null, perfil: null })
    fetchFalso.mockImplementation(async (url) =>
      String(url).endsWith('/auth/refresh')
        ? json(200, { accessToken: nuevo, refreshToken: 'refresco-2', tokenType: 'Bearer', expiresIn: 900 })
        : json(200, PERFIL),
    )

    await useAuthStore.getState().restaurarSesion()

    expect(useAuthStore.getState().autenticado()).toBe(true)
    expect(useAuthStore.getState().token).toBe(nuevo)
  })

  it.each([
    ['rechaza el refresco, vuelve al login', () => Promise.resolve(json(401, { code: 'REFRESCO_INVALIDO' })), null],
    ['no responde, conserva lo guardado', () => Promise.reject(new TypeError('sin red')), 'refresco-1'],
  ])('al recargar con el token vencido, si G7 %s', async (_caso, respuesta, refrescoGuardado) => {
    window.localStorage.setItem('retail.token', token(-30, 'vencido'))
    useAuthStore.setState({ token: null, refresco: null, perfil: null })
    fetchFalso.mockImplementation(respuesta)

    await useAuthStore.getState().restaurarSesion()

    expect(useAuthStore.getState().autenticado()).toBe(false)
    expect(useAuthStore.getState().restaurando).toBe(false)
    expect(window.localStorage.getItem('retail.refresco')).toBe(refrescoGuardado)
  })

  it('al salir, revoca el refresco en G7 y sale aunque G7 no responda', async () => {
    fetchFalso.mockRejectedValue(new TypeError('sin red'))

    useAuthStore.getState().salir()

    expect(useAuthStore.getState().autenticado()).toBe(false)
    await vi.waitFor(() => expect(llamadas('/auth/logout')).toHaveLength(1))
  })
})
