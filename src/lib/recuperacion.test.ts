import { describe, expect, it } from 'vitest'
import { RECUPERACION_G7_POR_DEFECTO, urlRecuperacion } from './recuperacion'

describe('urlRecuperacion (F1 · RF-01, recuperación delegada a G7)', () => {
  it('sin configuración abre la SPA desplegada de G7 con el canal RETAIL', () => {
    expect(urlRecuperacion(undefined)).toBe(`${RECUPERACION_G7_POR_DEFECTO}?canal=RETAIL`)
    expect(urlRecuperacion('  ')).toBe(`${RECUPERACION_G7_POR_DEFECTO}?canal=RETAIL`)
  })

  it('usa la URL configurada y le fija el canal RETAIL', () => {
    expect(urlRecuperacion('https://seguridad.example.pe/recuperar-contrasena')).toBe(
      'https://seguridad.example.pe/recuperar-contrasena?canal=RETAIL',
    )
  })

  it.each([
    ['http sin TLS', 'http://seguridad.example.pe/recuperar-contrasena'],
    ['otra ruta', 'https://seguridad.example.pe/login'],
    ['parámetros propios', 'https://seguridad.example.pe/recuperar-contrasena?canal=MARKETPLACE'],
    ['fragmento', 'https://seguridad.example.pe/recuperar-contrasena#x'],
    ['credenciales en la URL', 'https://u:p@seguridad.example.pe/recuperar-contrasena'],
    ['texto que no es URL', 'recuperar-contrasena'],
  ])('rechaza una URL configurada insegura: %s', (_caso, base) => {
    expect(urlRecuperacion(base)).toBeNull()
  })

  it('acepta http://localhost solo cuando se permite (desarrollo)', () => {
    const local = 'http://localhost:5174/recuperar-contrasena'
    expect(urlRecuperacion(local)).toBeNull()
    expect(urlRecuperacion(local, true)).toBe(`${local}?canal=RETAIL`)
  })
})
