/**
 * Estado global de la sesión del vendedor (F1).
 *
 * Es uno de los tres estados que `AGENTS.md` autoriza a vivir en el store global, junto con el
 * turno de caja y el carrito. Lo que el usuario escribe en el formulario de login no entra aquí:
 * eso es estado local de la pantalla.
 */
import { create } from 'zustand'
import {
  ApiError,
  definirToken,
  registrarPerdidaDeSesion,
  registrarRenovacion,
  type ResultadoRenovacion,
} from '../api/http'
import {
  cerrarSesionRemota,
  esDesafioMfa,
  iniciarSesion,
  nombreDelToken,
  obtenerPerfil,
  renovarToken,
  solicitarCodigo,
  verificarCodigo,
  type Perfil,
  type RespuestaLogin,
} from '../api/seguridad'
import { tokenVigente, vigenciaRestanteMs } from '../lib/token'

const CLAVE_TOKEN = 'retail.token'
const CLAVE_REFRESCO = 'retail.refresco'

/** El token de G7 dura 15 minutos: se renueva cuando le quedan menos de 3. */
const MARGEN_RENOVACION_MS = 3 * 60_000
const REVISION_MS = 20_000

/** Segundo factor en curso: G7 ya validó la contraseña y espera el código del correo. */
export interface DesafioPendiente {
  challengeToken: string
  destino: string | null
}

interface EstadoAuth {
  token: string | null
  /** Refresco de un solo uso de G7; `null` en el modo simulado. */
  refresco: string | null
  desafio: DesafioPendiente | null
  perfil: Perfil | null
  nombre: string | null
  cargando: boolean
  error: string | null
  /**
   * True mientras se valida contra el backend un token guardado de una sesión anterior. Las rutas
   * protegidas esperan en vez de redirigir: si no, recargar /pickup llevaría al login y de ahí al
   * mostrador, aunque la sesión fuera válida.
   */
  restaurando: boolean
  /** Hay perfil y un token vigente, o uno vencido que todavía se puede renovar. */
  autenticado: () => boolean
  entrar: (correo: string, clave: string) => Promise<boolean>
  confirmarCodigo: (codigo: string) => Promise<boolean>
  reenviarCodigo: () => Promise<void>
  cancelarDesafio: () => void
  /** RF-03: pide un token nuevo a G7. Varias llamadas a la vez comparten una sola renovación. */
  renovar: () => Promise<ResultadoRenovacion>
  restaurarSesion: () => Promise<void>
  salir: () => void
}

/** El token sobrevive a una recarga: un vendedor no debería reloguearse por refrescar la página. */
function leer(clave: string): string | null {
  try {
    return window.localStorage.getItem(clave)
  } catch {
    return null
  }
}

function guardar(clave: string, valor: string | null): void {
  try {
    if (valor) window.localStorage.setItem(clave, valor)
    else window.localStorage.removeItem(clave)
  } catch {
    // Modo privado o almacenamiento bloqueado: la sesión sigue viva en memoria.
  }
}

/**
 * Dos pestañas del POS comparten el refresco, y G7 cierra la sesión si lo recibe dos veces. El
 * bloqueo del navegador deja que renueve una sola; la otra toma el token que ya quedó guardado.
 */
function conBloqueo<T>(accion: () => Promise<T>): Promise<T> {
  const bloqueos = typeof navigator === 'undefined' ? undefined : navigator.locks
  return bloqueos ? (bloqueos.request('retail.sesion', accion) as Promise<T>) : accion()
}

let renovacionEnCurso: Promise<ResultadoRenovacion> | null = null

export const useAuthStore = create<EstadoAuth>((set, get) => {
  /** Con el token de G7 en mano, resuelve el perfil: sin él la sesión no está completa. */
  async function abrirSesion(sesion: RespuestaLogin): Promise<boolean> {
    const refresco = sesion.refreshToken ?? null
    guardar(CLAVE_TOKEN, sesion.accessToken)
    guardar(CLAVE_REFRESCO, refresco)
    set({ token: sesion.accessToken, refresco })
    definirToken(sesion.accessToken)
    const perfil = await obtenerPerfil()
    set({ perfil, nombre: nombreDelToken(sesion.accessToken), desafio: null, cargando: false })
    return true
  }

  function fallar(error: unknown): false {
    definirToken(null)
    guardar(CLAVE_TOKEN, null)
    guardar(CLAVE_REFRESCO, null)
    set({ token: null, refresco: null, perfil: null, nombre: null, cargando: false, error: mensajeDe(error) })
    return false
  }

  async function renovarUnaVez(): Promise<ResultadoRenovacion> {
    const guardado = leer(CLAVE_TOKEN)
    if (guardado && guardado !== get().token && vigenciaRestanteMs(guardado) > MARGEN_RENOVACION_MS) {
      definirToken(guardado)
      set({ token: guardado, refresco: leer(CLAVE_REFRESCO) })
      return 'renovada'
    }
    const refresco = leer(CLAVE_REFRESCO) ?? get().refresco
    if (!refresco) return 'rechazada'
    try {
      const sesion = await renovarToken(refresco)
      const nuevo = sesion.refreshToken ?? null
      guardar(CLAVE_TOKEN, sesion.accessToken)
      guardar(CLAVE_REFRESCO, nuevo)
      definirToken(sesion.accessToken)
      set({ token: sesion.accessToken, refresco: nuevo })
      return 'renovada'
    } catch (error) {
      const rechazo = error instanceof ApiError && (error.status === 400 || error.status === 401 || error.status === 403)
      return rechazo ? 'rechazada' : 'sin-respuesta'
    }
  }

  return {
    token: null,
    refresco: null,
    desafio: null,
    perfil: null,
    nombre: null,
    cargando: false,
    error: null,
    restaurando: leer(CLAVE_TOKEN) !== null,

    autenticado: () => {
      const { token, refresco, perfil } = get()
      return token !== null && perfil !== null && (refresco !== null || tokenVigente(token))
    },

    async entrar(correo, clave) {
      set({ cargando: true, error: null })
      try {
        const respuesta = await iniciarSesion(correo, clave)
        if (!esDesafioMfa(respuesta)) return await abrirSesion(respuesta)

        const destino = await solicitarCodigo(respuesta.challengeToken)
        set({ desafio: { challengeToken: respuesta.challengeToken, destino }, cargando: false })
        return false
      } catch (error) {
        return fallar(error)
      }
    },

    async confirmarCodigo(codigo) {
      const { desafio } = get()
      if (!desafio) return false
      set({ cargando: true, error: null })
      try {
        return await abrirSesion(await verificarCodigo(desafio.challengeToken, codigo))
      } catch (error) {
        // Con el desafío vencido no sirve pedir otro código: hay que volver a poner la contraseña.
        if (error instanceof ApiError && error.codigo === 'TOKEN_INVALIDO') set({ desafio: null })
        return fallar(error)
      }
    },

    async reenviarCodigo() {
      const { desafio } = get()
      if (!desafio) return
      set({ cargando: true, error: null })
      try {
        const destino = await solicitarCodigo(desafio.challengeToken)
        set({ desafio: { ...desafio, destino }, cargando: false })
      } catch (error) {
        if (error instanceof ApiError && error.codigo === 'TOKEN_INVALIDO') set({ desafio: null })
        fallar(error)
      }
    },

    cancelarDesafio: () => set({ desafio: null, error: null }),

    renovar() {
      renovacionEnCurso ??= conBloqueo(renovarUnaVez).finally(() => {
        renovacionEnCurso = null
      })
      return renovacionEnCurso
    },

    async restaurarSesion() {
      const token = leer(CLAVE_TOKEN)
      const refresco = leer(CLAVE_REFRESCO)
      if (!token || (!tokenVigente(token) && !refresco)) {
        // Nada que restaurar, o un token vencido que no se puede renovar.
        if (token) get().salir()
        set({ restaurando: false })
        return
      }

      set({ restaurando: true, token, refresco })
      definirToken(token)
      try {
        if (!tokenVigente(token)) {
          const resultado = await get().renovar()
          // Si G7 no responde se conserva lo guardado: al recargar se vuelve a intentar.
          if (resultado === 'sin-respuesta') return
          if (resultado === 'rechazada') {
            get().salir()
            return
          }
        }
        const perfil = await obtenerPerfil()
        set({ perfil, nombre: nombreDelToken(get().token ?? token) })
      } catch {
        // Token revocado o backend que lo rechaza: se limpia en silencio y la app pide login otra vez.
        get().salir()
      } finally {
        set({ restaurando: false })
      }
    },

    salir() {
      const { refresco } = get()
      definirToken(null)
      guardar(CLAVE_TOKEN, null)
      guardar(CLAVE_REFRESCO, null)
      set({ token: null, refresco: null, desafio: null, perfil: null, nombre: null, error: null })
      if (refresco) void cerrarSesionRemota(refresco)
    },
  }
})

/** Si el backend responde 401 en cualquier llamada, la sesión se cierra sola. */
registrarPerdidaDeSesion(() => useAuthStore.getState().salir())
registrarRenovacion(() => useAuthStore.getState().renovar())

/** Renueva antes de que el token venza, para que el vendedor no note el cambio. */
export function mantenerSesionViva(): () => void {
  const revisar = () => {
    const { token, refresco, perfil, renovar } = useAuthStore.getState()
    if (!token || !refresco || !perfil) return
    if (vigenciaRestanteMs(token) < MARGEN_RENOVACION_MS) void renovar()
  }
  const reloj = window.setInterval(revisar, REVISION_MS)
  return () => window.clearInterval(reloj)
}

function mensajeDe(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.sinConexion) return 'No se pudo contactar al servidor. Revisa tu conexión.'
    if (error.codigo === 'CODIGO_INVALIDO') return 'El código no es correcto. Revísalo y vuelve a intentarlo.'
    if (error.codigo === 'OTP_INTENTOS_AGOTADOS') return 'Se agotaron los intentos. Pide un código nuevo.'
    if (error.codigo === 'OTP_EXPIRADO') return 'El código venció. Pide uno nuevo.'
    if (error.codigo === 'TOKEN_INVALIDO') return 'La verificación venció. Vuelve a escribir tu contraseña.'
    if (error.status === 401) return 'El correo o la contraseña no son correctos.'
    if (error.codigo === 'FORBIDDEN_USUARIO_SIN_TIENDA') {
      return 'Tu usuario no está habilitado para operar en esta tienda.'
    }
    return error.message
  }
  return 'Ocurrió un error inesperado. Intenta de nuevo.'
}
