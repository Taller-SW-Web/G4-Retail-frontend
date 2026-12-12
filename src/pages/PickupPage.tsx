import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { IconArrowLeft, IconPackage } from '@tabler/icons-react'
import Badge from '../components/atoms/Badge'
import Button from '../components/atoms/Button'
import Alert from '../components/molecules/Alert'
import EmptyState from '../components/molecules/EmptyState'
import SearchBar from '../components/molecules/SearchBar'
import DeliveryModal from '../components/organisms/pickup/DeliveryModal'
import PickupCard from '../components/organisms/pickup/PickupCard'
import { listarPickups, type PedidoPickup } from '../api/pickupApi'
import { ApiError } from '../api/http'
import { usePickupStore } from '../store/pickup'

export const REFRESCO_BANDEJA_MS = 30_000

/** Fecha local `YYYY-MM-DD`, comparable con el valor de un input date. */
const diaLocal = (iso: string) => {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/**
 * F7: Entrega del Producto en Tienda Física / Pickup (RF-18, RF-19)
 * Asignado a: MAYLLE
 */
const ESTADO_LEGIBLE: Record<string, string> = {
  EN_PREPARACION: 'en preparación en el almacén',
  EN_CAMINO_A_TIENDA: 'en camino a la tienda',
  LISTO_PARA_RECOJO: 'listo para recojo',
}

function fechaCorta(iso: string): string {
  const fecha = new Date(iso)
  return Number.isNaN(fecha.getTime())
    ? iso
    : fecha.toLocaleDateString('es-PE', { day: '2-digit', month: '2-digit' })
}

export default function PickupPage() {
  const setPendientes = usePickupStore((s) => s.setPendientes)
  const [pedidos, setPedidos] = useState<PedidoPickup[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busqueda, setBusqueda] = useState('')
  const [fecha, setFecha] = useState('')
  const [enEntrega, setEnEntrega] = useState<PedidoPickup | null>(null)

  const [intento, setIntento] = useState(0)

  useEffect(() => {
    let vigente = true
    setError(null)
    listarPickups()
      .then((lista) => {
        if (vigente) setPedidos(lista)
      })
      .catch((err) => {
        if (vigente) setError(err instanceof ApiError ? err.message : 'Revisa la conexión e intenta nuevamente.')
      })
    return () => {
      vigente = false
    }
  }, [intento])

  // Los pedidos los deja listos otro módulo: la bandeja se actualiza sola. Si un refresco falla, se
  // conserva la lista que ya se ve.
  useEffect(() => {
    let vigente = true
    const refrescar = () => {
      listarPickups()
        .then((lista) => {
          if (!vigente) return
          setPedidos(lista)
          setError(null)
        })
        .catch(() => undefined)
    }
    const reloj = window.setInterval(refrescar, REFRESCO_BANDEJA_MS)
    window.addEventListener('focus', refrescar)
    return () => {
      vigente = false
      window.clearInterval(reloj)
      window.removeEventListener('focus', refrescar)
    }
  }, [])

  const listos = pedidos?.filter((p) => p.estado === 'LISTO_PARA_RECOJO') ?? []
  useEffect(() => {
    if (pedidos) setPendientes(listos.length)
  }, [pedidos, listos.length, setPendientes])

  const termino = busqueda.trim().toLowerCase()
  const coincide = (p: PedidoPickup) => !termino || (p.clienteDni ?? '').includes(termino) || p.pedidoId.toLowerCase().includes(termino)
  const visibles = listos.filter((p) => coincide(p) && (!fecha || diaLocal(p.fechaArriboTienda) === fecha))
  // Heurística S11, hallazgo 7.3: decir en qué estado está el pedido, no solo que no se puede entregar.
  const noDisponible = termino ? pedidos?.find((p) => p.estado !== 'LISTO_PARA_RECOJO' && coincide(p)) : undefined

  return (
    <div className="min-h-screen bg-[var(--color-surface-cloud)] p-6">
      <header className="mb-6 flex flex-wrap items-center gap-4 rounded-2xl border border-[var(--color-border-default)] bg-white p-5 shadow-sm">
        <Link to="/pos">
          <Button variant="secondary" className="gap-2">
            <IconArrowLeft size={18} /> Volver al POS
          </Button>
        </Link>
        <h1 className="font-heading text-2xl font-bold uppercase text-[var(--color-text-primary)]">Entregas en Tienda (Pickup)</h1>
        {pedidos && <Badge tone="brand">{listos.length} pendientes</Badge>}
      </header>

      <main className="flex flex-col gap-6">
        <div className="grid grid-cols-1 items-end gap-4 sm:grid-cols-[minmax(0,1fr)_auto]">
          <SearchBar value={busqueda} onChange={setBusqueda} placeholder="Busca por DNI del comprador o código de pedido" />
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-semibold">Fecha de arribo a tienda</span>
            <input
              type="date"
              value={fecha}
              onChange={(e) => setFecha(e.target.value)}
              className="rounded-xl border border-[var(--color-border-default)] bg-white px-4 py-3 shadow-sm"
            />
          </label>
        </div>

        {noDisponible && (
          <Alert tono="warning">
            El pedido {noDisponible.pedidoId} está {ESTADO_LEGIBLE[noDisponible.estado]}
            {noDisponible.fechaArriboTienda ? ` · llega a esta tienda el ${fechaCorta(noDisponible.fechaArriboTienda)}` : ''}.
            Todavía no se puede entregar.
          </Alert>
        )}

        {error ? (
          <div className="flex flex-col items-start gap-3">
            <Alert tono="error" title="No se pudo cargar la bandeja de recojos">
              {error}
            </Alert>
            <Button variant="secondary" onClick={() => setIntento((n) => n + 1)}>
              Reintentar
            </Button>
          </div>
        ) : !pedidos ? (
          <p role="status" className="p-8 text-center text-sm text-[var(--color-text-secondary)]">
            Cargando pedidos…
          </p>
        ) : visibles.length === 0 ? (
          !noDisponible && (
            <EmptyState
              icon={<IconPackage size={24} />}
              title={listos.length === 0 ? 'Todo entregado' : 'Sin coincidencias'}
              description={
                listos.length === 0
                  ? 'No hay paquetes pendientes de recojo en esta tienda.'
                  : 'Ningún pedido listo para recojo coincide con la búsqueda.'
              }
            />
          )
        ) : (
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-4">
            {visibles.map((pedido) => (
              <PickupCard key={pedido.pedidoId} pedido={pedido} destacado={!!termino} onProcesar={setEnEntrega} />
            ))}
          </ul>
        )}
      </main>

      {enEntrega && (
        <DeliveryModal
          pedido={enEntrega}
          onClose={() => setEnEntrega(null)}
          onEntregado={(pedidoId) => setPedidos((lista) => lista?.filter((p) => p.pedidoId !== pedidoId) ?? null)}
        />
      )}
    </div>
  )
}
