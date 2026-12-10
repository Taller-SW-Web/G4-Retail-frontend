import { afterEach, describe, expect, it, vi } from 'vitest'

/**
 * Contrato v0.6.0 §2.8 y seguridad.md SEG-7: a través del API Management, el POS envía su clave de
 * suscripción solo al backend de Retail, nunca a otros módulos (G7).
 */
async function cargarHttp(clave?: string) {
  vi.resetModules()
  vi.stubEnv('VITE_API_URL', 'https://apim.retail.test')
  if (clave !== undefined) vi.stubEnv('VITE_APIM_KEY', clave)
  return import('./http')
}

function fetchSimulado() {
  const llamada = vi.fn(async () => new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } }))
  vi.stubGlobal('fetch', llamada)
  return llamada
}

const cabecerasDe = (llamada: ReturnType<typeof fetchSimulado>, i = 0) =>
  (llamada.mock.calls[i] as unknown as [string, RequestInit])[1].headers as Record<string, string>

describe('Clave de suscripción del APIM', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('con VITE_APIM_KEY, las llamadas a Retail llevan Ocp-Apim-Subscription-Key', async () => {
    const llamada = fetchSimulado()
    const { api } = await cargarHttp('clave-de-prueba')

    await api.get('/api/v1/retail/perfil')

    expect(cabecerasDe(llamada)['Ocp-Apim-Subscription-Key']).toBe('clave-de-prueba')
  })

  it('el heartbeat también pasa por el APIM con la clave', async () => {
    const llamada = fetchSimulado()
    const { consultarSalud } = await cargarHttp('clave-de-prueba')

    await consultarSalud(new AbortController().signal)

    expect(cabecerasDe(llamada)['Ocp-Apim-Subscription-Key']).toBe('clave-de-prueba')
  })

  it('nunca envía la clave a otro módulo (login de G7)', async () => {
    const llamada = fetchSimulado()
    const { api } = await cargarHttp('clave-de-prueba')

    await api.post('https://g7.seguridad.test/api/v1/auth/login', { correo: 'a@b.pe' })

    expect(cabecerasDe(llamada)['Ocp-Apim-Subscription-Key']).toBeUndefined()
  })

  it('sin VITE_APIM_KEY no agrega la cabecera (llamada directa a Railway)', async () => {
    const llamada = fetchSimulado()
    const { api } = await cargarHttp()

    await api.get('/api/v1/retail/perfil')

    expect(cabecerasDe(llamada)['Ocp-Apim-Subscription-Key']).toBeUndefined()
  })
})
