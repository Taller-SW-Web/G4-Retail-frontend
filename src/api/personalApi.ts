/**
 * Personal de la tienda (F1 · RF-02). Contrato `api-contracts.md` §5.1.1, solo SUPERVISOR.
 *
 * Con `VITE_USE_MOCKS=true` trabaja sobre una lista de ejemplo en memoria.
 */
import { api, USA_MOCKS } from './http'
import type { Perfil } from './seguridad'

export type PerfilTienda = Perfil['perfilTienda']

export interface PersonaTienda {
  personalId: string
  codigoVendedor: string
  perfilTienda: PerfilTienda
  registradoEn: string
  /** Es quien consulta: no puede cambiar su propio perfil. */
  propio: boolean
}

let simulado: PersonaTienda[] = [
  { personalId: 'sim-1', codigoVendedor: 'VEN-001', perfilTienda: 'VENDEDOR', registradoEn: '2026-12-12T09:30:00Z', propio: false },
  { personalId: 'sim-2', codigoVendedor: 'SUP-001', perfilTienda: 'SUPERVISOR', registradoEn: '2026-10-05T14:00:00Z', propio: true },
]

export async function listarPersonal(): Promise<PersonaTienda[]> {
  if (USA_MOCKS) return simulado
  return api.get<PersonaTienda[]>('/api/v1/retail/personal')
}

export async function cambiarPerfil(personalId: string, perfilTienda: PerfilTienda): Promise<PersonaTienda> {
  if (USA_MOCKS) {
    simulado = simulado.map((p) => (p.personalId === personalId ? { ...p, perfilTienda } : p))
    return simulado.find((p) => p.personalId === personalId)!
  }
  return api.put<PersonaTienda>(`/api/v1/retail/personal/${personalId}/perfil`, { perfilTienda })
}
