import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { IconArrowLeft, IconRefresh } from '@tabler/icons-react'
import { cambiarPerfil, listarPersonal, type PersonaTienda } from '../api/personalApi'
import Badge from '../components/atoms/Badge'
import Button from '../components/atoms/Button'
import Alert from '../components/molecules/Alert'
import ConfirmDialog from '../components/molecules/ConfirmDialog'

const formatoFecha = new Intl.DateTimeFormat('es-PE', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Lima' })
const mensajeDe = (error: unknown) => (error instanceof Error ? error.message : 'Ocurrió un error inesperado. Intenta de nuevo.')
const etiquetaCambio = (persona: PersonaTienda) =>
  persona.perfilTienda === 'SUPERVISOR' ? 'Volver a vendedor' : 'Hacer supervisor'

/**
 * F1: Personal de la tienda (RF-02). Ruta `/personal`, solo SUPERVISOR.
 *
 * Las cuentas las crea Seguridad (G7); aquí la tienda decide quién es supervisor.
 */
export default function PersonalPage() {
  const [personal, setPersonal] = useState<PersonaTienda[]>([])
  const [cargando, setCargando] = useState(true)
  const [guardando, setGuardando] = useState(false)
  const [elegida, setElegida] = useState<PersonaTienda | null>(null)
  const [aviso, setAviso] = useState<{ tono: 'success' | 'error'; titulo: string; texto: string } | null>(null)

  const recargar = useCallback(async () => {
    setCargando(true)
    try {
      setPersonal(await listarPersonal())
      setAviso(null)
    } catch (error) {
      setAviso({ tono: 'error', titulo: 'No se pudo cargar el personal', texto: mensajeDe(error) })
    } finally {
      setCargando(false)
    }
  }, [])

  useEffect(() => {
    void recargar()
  }, [recargar])

  async function confirmar() {
    if (!elegida) return
    setGuardando(true)
    try {
      const cambiada = await cambiarPerfil(elegida.personalId, elegida.perfilTienda === 'SUPERVISOR' ? 'VENDEDOR' : 'SUPERVISOR')
      setPersonal((lista) => lista.map((p) => (p.personalId === cambiada.personalId ? cambiada : p)))
      setAviso({
        tono: 'success',
        titulo: 'Perfil actualizado',
        texto: `${cambiada.codigoVendedor} ahora es ${cambiada.perfilTienda.toLowerCase()}. Lo verá al recargar su POS o volver a entrar.`,
      })
    } catch (error) {
      setAviso({ tono: 'error', titulo: 'No se pudo cambiar el perfil', texto: mensajeDe(error) })
    } finally {
      setGuardando(false)
      setElegida(null)
    }
  }

  return (
    <div className="min-h-screen bg-[var(--color-surface-cloud)] p-4 md:p-6">
      <header className="mb-6 flex flex-wrap items-center gap-4 rounded-2xl border border-[var(--color-border-default)] bg-white p-5 shadow-sm">
        <Link to="/pos">
          <Button variant="secondary" className="gap-2">
            <IconArrowLeft size={20} aria-hidden="true" /> Volver al POS
          </Button>
        </Link>
        <h1 className="font-heading text-2xl font-bold uppercase text-[var(--color-text-primary)]">Personal de la tienda</h1>
        <Button variant="outline" className="ml-auto gap-2" onClick={() => void recargar()} disabled={cargando}>
          <IconRefresh size={16} aria-hidden="true" /> Actualizar
        </Button>
      </header>

      <main className="space-y-4 rounded-2xl border border-[var(--color-border-default)] bg-white p-5 shadow-sm">
        <p className="text-sm text-[var(--color-text-secondary)]">
          Quien entra por primera vez con su cuenta de vendedor aparece aquí. Un supervisor, además de vender, emite actas de
          merma y gestiona al personal.
        </p>
        {aviso && (
          <Alert tono={aviso.tono} title={aviso.titulo}>
            {aviso.texto}
          </Alert>
        )}
        {cargando && personal.length === 0 && (
          <p role="status" className="text-sm text-[var(--color-text-secondary)]">Cargando personal…</p>
        )}
        {personal.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Personal activo de la tienda</caption>
              <thead className="border-b border-[var(--color-border-default)] text-xs uppercase tracking-wide text-[var(--color-text-secondary)]">
                <tr>
                  <th scope="col" className="px-3 py-2">Código</th>
                  <th scope="col" className="px-3 py-2">Perfil</th>
                  <th scope="col" className="px-3 py-2"><span className="sr-only">Acción</span></th>
                </tr>
              </thead>
              <tbody>
                {personal.map((persona) => (
                  <tr key={persona.personalId} className="border-b border-[var(--color-border-default)] last:border-0">
                    <td className="px-3 py-3">
                      <p className="font-semibold">{persona.codigoVendedor}</p>
                      <p className="text-xs text-[var(--color-text-secondary)] tabular-nums">
                        Desde {formatoFecha.format(new Date(persona.registradoEn))}
                      </p>
                    </td>
                    <td className="px-3 py-3">
                      <Badge tone={persona.perfilTienda === 'SUPERVISOR' ? 'info' : 'neutral'}>
                        {persona.perfilTienda === 'SUPERVISOR' ? 'Supervisor' : 'Vendedor'}
                      </Badge>
                    </td>
                    <td className="px-3 py-3 text-right">
                      {persona.propio ? (
                        <span className="text-[var(--color-text-secondary)]">Tú</span>
                      ) : (
                        <Button variant="outline" onClick={() => setElegida(persona)}>{etiquetaCambio(persona)}</Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>

      {elegida && (
        <ConfirmDialog
          title={`Cambiar el perfil de ${elegida.codigoVendedor}`}
          confirmLabel={etiquetaCambio(elegida)}
          loading={guardando}
          onConfirm={() => void confirmar()}
          onCancel={() => setElegida(null)}
        >
          {elegida.perfilTienda === 'SUPERVISOR'
            ? 'Dejará de emitir actas de merma y de gestionar al personal. Podrá seguir vendiendo.'
            : 'Podrá emitir actas de merma y cambiar el perfil del personal de la tienda.'}
        </ConfirmDialog>
      )}
    </div>
  )
}
