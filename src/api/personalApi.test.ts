import { afterEach, describe, expect, it, vi } from 'vitest'

const http = vi.hoisted(() => ({ api: { get: vi.fn(), put: vi.fn() }, USA_MOCKS: false }))
vi.mock('./http', () => http)

afterEach(() => {
  vi.resetModules()
  vi.resetAllMocks()
  http.USA_MOCKS = false
})

describe('personalApi (F1 · RF-02, contrato §5.1.1)', () => {
  it('usa las rutas y el cuerpo del contrato', async () => {
    const { cambiarPerfil, listarPersonal } = await import('./personalApi')
    http.api.get.mockResolvedValue([])
    http.api.put.mockResolvedValue({ personalId: 'p-1', perfilTienda: 'SUPERVISOR' })

    expect(await listarPersonal()).toEqual([])
    expect((await cambiarPerfil('p-1', 'SUPERVISOR')).perfilTienda).toBe('SUPERVISOR')

    expect(http.api.get).toHaveBeenCalledWith('/api/v1/retail/personal')
    expect(http.api.put).toHaveBeenCalledWith('/api/v1/retail/personal/p-1/perfil', { perfilTienda: 'SUPERVISOR' })
  })

  it('en modo simulado el cambio queda en la lista y no llama al servidor', async () => {
    http.USA_MOCKS = true
    const { cambiarPerfil, listarPersonal } = await import('./personalApi')

    await cambiarPerfil('sim-1', 'SUPERVISOR')

    expect((await listarPersonal()).find((p) => p.personalId === 'sim-1')?.perfilTienda).toBe('SUPERVISOR')
    expect(http.api.put).not.toHaveBeenCalled()
  })
})
