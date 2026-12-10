import { describe, expect, it } from 'vitest'
import vercel from '../../vercel.json'

/**
 * seguridad.md SEG-1 (OWASP A02 Security Misconfiguration): el frontend publicado en Vercel envía
 * cabeceras de seguridad. Antes del Hito 6 no enviaba ninguna (ZAP: CSP, HSTS y anti-clickjacking ausentes).
 */
const cabeceras: Record<string, string> = Object.fromEntries(
  vercel.headers.flatMap((regla) => regla.headers.map((c) => [c.key.toLowerCase(), c.value])),
)
const csp: Record<string, string[]> = Object.fromEntries(
  cabeceras['content-security-policy'].split(';').map((d) => {
    const [nombre, ...valores] = d.trim().split(/\s+/)
    return [nombre, valores]
  }),
)

describe('Cabeceras de seguridad de Vercel', () => {
  it('se aplican a todas las rutas', () => {
    expect(vercel.headers.some((regla) => regla.source === '/(.*)')).toBe(true)
  })

  it('la CSP solo permite scripts propios: sin inline ni eval (mitiga XSS)', () => {
    expect(csp['script-src']).toEqual(["'self'"])
    expect(cabeceras['content-security-policy']).not.toContain('unsafe-eval')
    expect(csp['object-src']).toEqual(["'none'"])
    expect(csp['base-uri']).toEqual(["'self'"])
  })

  it('impide incrustar el POS en otro sitio (clickjacking)', () => {
    expect(csp['frame-ancestors']).toEqual(["'none'"])
    expect(cabeceras['x-frame-options']).toBe('DENY')
  })

  it('obliga HTTPS y evita el sniffing de tipos', () => {
    expect(cabeceras['strict-transport-security']).toMatch(/max-age=\d{7,}/)
    expect(cabeceras['x-content-type-options']).toBe('nosniff')
    expect(csp['upgrade-insecure-requests']).toBeDefined()
  })

  it('las APIs de Retail, G5, G6 y G7 solo se llaman por HTTPS', () => {
    expect(csp['connect-src']).toEqual(["'self'", 'https:'])
  })
})
