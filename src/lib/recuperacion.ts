/**
 * Enlace «¿Olvidaste tu contraseña?» (F1 · RF-01, frontend 7).
 *
 * La recuperación es de Seguridad (G7): Retail solo abre su pantalla con el canal `RETAIL`, igual
 * que Marketplace (G1) con `MARKETPLACE`. G7 pide el correo, envía el enlace de un solo uso y recibe
 * la contraseña nueva; aquí no se llama a `/password/*` ni se guarda nada.
 */
export const RECUPERACION_G7_POR_DEFECTO = 'https://g7-seguridad-spa.onrender.com/recuperar-contrasena'

/**
 * URL de la recuperación de G7 con `canal=RETAIL`, o `null` si la configurada no es segura.
 *
 * Solo se acepta `https` con la ruta exacta `/recuperar-contrasena`, sin credenciales, parámetros
 * ni fragmento: así una variable mal puesta no convierte el enlace en una redirección a otro sitio.
 * El canal lo fija Retail; nunca se toma de la URL del navegador.
 *
 * @param base valor de `VITE_G7_RECOVERY_URL`; vacío usa la SPA desplegada de G7
 * @param permitirHttpLocal en desarrollo acepta `http://localhost` para probar con G7 local
 */
export function urlRecuperacion(base: string | undefined, permitirHttpLocal = false): string | null {
  const valor = base?.trim() ? base.trim() : RECUPERACION_G7_POR_DEFECTO
  let url: URL
  try {
    url = new URL(valor)
  } catch {
    return null
  }

  const httpLocal =
    permitirHttpLocal && url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname)
  if (url.protocol !== 'https:' && !httpLocal) return null
  if (url.username || url.password || url.search || url.hash) return null
  if (url.pathname !== '/recuperar-contrasena') return null

  url.searchParams.set('canal', 'RETAIL')
  return url.href
}
