/**
 * Sesión del vendedor (F1): iniciar sesión y resolver su perfil de mostrador.
 *
 * Son dos pasos contra dos servicios distintos, y conviene tenerlo claro:
 * 1. El **login** es de Seguridad (G7). Esta semana lo atiende el mock.
 * 2. El **perfil operativo** es de Retail, porque Seguridad no sabe qué puede hacer esa persona
 *    dentro de esta tienda. Ese endpoint siempre es real.
 */
import { api, USA_MOCKS, type Problema } from './http'
import { loginSimulado, type RespuestaLogin } from './mock/seguridad'
import { urlRecuperacion } from '../lib/recuperacion'

const rawAuthUrl = import.meta.env.VITE_AUTH_URL?.trim()
const AUTH_URL =
  (rawAuthUrl && !rawAuthUrl.includes('railway.app') ? rawAuthUrl : null) ||
  (import.meta.env.DEV && typeof window !== 'undefined'
    ? window.location.origin
    : 'https://g7-auth-service.onrender.com')
/** «¿Olvidaste tu contraseña?»: pantalla de recuperación de G7 con `canal=RETAIL`, o `null` si la URL configurada no es válida. */
export const URL_RECUPERACION = urlRecuperacion(import.meta.env.VITE_G7_RECOVERY_URL, import.meta.env.DEV)
/** Login simulado con usuarios semilla: solo en desarrollo, nunca con Seguridad (G7) real. */
export const USAR_AUTH_MOCK =
  import.meta.env.VITE_USE_AUTH_MOCK === 'true' ||
  (import.meta.env.VITE_USE_AUTH_MOCK !== 'false' && USA_MOCKS)

/** Respuesta de `GET /api/v1/retail/perfil` (contrato §5.1). */
export interface Perfil {
  usuarioId: string
  codigoVendedor: string
  perfilTienda: 'VENDEDOR' | 'SUPERVISOR'
  tiendaId: string
  activo: boolean
}

/** La cuenta tiene segundo factor: todavía no hay token (contrato de G7, `DesafioMfa`). */
export interface DesafioMfa {
  mfaRequerido: true
  challengeToken: string
}

export function esDesafioMfa(respuesta: RespuestaLogin | DesafioMfa): respuesta is DesafioMfa {
  return 'mfaRequerido' in respuesta && respuesta.mfaRequerido === true
}

export async function iniciarSesion(correo: string, clave: string): Promise<RespuestaLogin | DesafioMfa> {
  if (USAR_AUTH_MOCK) return loginSimulado(correo, clave)

  // Con Seguridad real solo G7 autentica: si rechaza o no responde, el error llega a la pantalla
  // de login. Los usuarios semilla existen únicamente en el modo simulado.
  return api.post<RespuestaLogin | DesafioMfa>(`${AUTH_URL}/api/v1/auth/login`, {
    correo: correo.trim().toLowerCase(),
    contrasena: clave,
  })
}

/** G7 envía el código de 6 dígitos al correo de la cuenta y devuelve el destino enmascarado. */
export async function solicitarCodigo(challengeToken: string): Promise<string | null> {
  const envio = await api.post<{ destinoEnmascarado?: string }>(`${AUTH_URL}/api/v1/auth/otp/solicitar`, {
    challengeToken,
    canal: 'EMAIL',
  })
  return envio.destinoEnmascarado ?? null
}

export function verificarCodigo(challengeToken: string, codigo: string): Promise<RespuestaLogin> {
  return api.post<RespuestaLogin>(`${AUTH_URL}/api/v1/auth/otp/verificar`, { challengeToken, codigo })
}

/** RF-03: canjea el refresco por un par nuevo. G7 acepta cada refresco una sola vez. */
export function renovarToken(refreshToken: string): Promise<RespuestaLogin> {
  return api.post<RespuestaLogin>(`${AUTH_URL}/api/v1/auth/refresh`, { refreshToken })
}

/** Revoca el refresco en G7. Si falla, la sesión local se cierra igual. */
export async function cerrarSesionRemota(refreshToken: string): Promise<void> {
  try {
    await api.post<void>(`${AUTH_URL}/api/v1/auth/logout`, { refreshToken })
  } catch {
    // Sin respuesta de G7: el refresco vence solo.
  }
}

export function obtenerPerfil(): Promise<Perfil> {
  return api.get<Perfil>('/api/v1/retail/perfil')
}

/**
 * Lee las claims del token sin verificar su firma.
 *
 * Verificar es trabajo del backend, que es quien tiene la clave. Aquí solo se saca el nombre para
 * mostrarlo en pantalla, porque no está en la base de datos de Retail: el nombre es dato de
 * Seguridad y viaja dentro del token.
 */
export function nombreDelToken(token: string): string | null {
  try {
    const carga = token.split('.')[1]
    const json = atob(carga.replace(/-/g, '+').replace(/_/g, '/'))
    const claims = JSON.parse(decodeURIComponent(escape(json))) as {
      nombre?: string
      nombreCompleto?: string
      email?: string
      sub?: string
    }
    return claims.nombre ?? claims.nombreCompleto ?? claims.email ?? claims.sub ?? null
  } catch {
    return null
  }
}

export type { Problema, RespuestaLogin }
