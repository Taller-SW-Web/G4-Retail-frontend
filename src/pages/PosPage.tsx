import { useEffect, useMemo, useRef, useState } from 'react'
import {
  IconAlertTriangle,
  IconArrowsExchange,
  IconLock,
  IconBolt,
  IconCash,
  IconClipboardList,
  IconFileCertificate,
  IconFileSearch,
  IconPackage,
  IconPackageExport,
  IconReceipt2,
  IconSearch,
  IconShoppingCart,
  IconUsers,
} from '@tabler/icons-react'
import { Link, useNavigate } from 'react-router-dom'
import Badge from '../components/atoms/Badge'
import Button from '../components/atoms/Button'
import CategoryFilter from '../components/molecules/CategoryFilter'
import ConfirmDialog from '../components/molecules/ConfirmDialog'
import EmptyState from '../components/molecules/EmptyState'
import OfflineBanner from '../components/molecules/OfflineBanner'
import SearchBar from '../components/molecules/SearchBar'
import StatCard from '../components/molecules/StatCard'
import UserSessionBadge from '../components/organisms/auth/UserSessionBadge'
import CartPanel from '../components/organisms/carrito/CartPanel'
import ProductCard from '../components/organisms/catalogo/ProductCard'
import ProductDetailModal from '../components/organisms/catalogo/ProductDetailModal'
import ScannerSimulator from '../components/organisms/catalogo/ScannerSimulator'
import ShiftOpenModal from '../components/organisms/caja/ShiftOpenModal'
import ControlTowerMenu from '../components/organisms/control/ControlTowerMenu'
import PromoBanner from '../components/molecules/PromoBanner'
import { useCampanasVigentes } from '../hooks/useCampanasVigentes'
import { useTurnoVigente } from '../hooks/useTurnoVigente'
import { useCajaStore } from '../store/caja'
import { useAuthStore } from '../store/authStore'
import { useCartStore } from '../store/cart'
import { getCartItemCount, precioDeCobro, skuDeLinea } from '../lib/cart'
import { useTotalesCarrito } from '../hooks/useTotalesCarrito'
import { conNombrePromocion } from '../lib/nombrePromocion'
import { formatCurrency } from '../lib/format'
import { resolveScan, sampleBarcodes } from '../lib/scanner'
import { productoDeVariante } from '../lib/catalog'
import { resolverCodigoBarras } from '../api/catalogoApi'
import Modal from '../components/molecules/Modal'
import CustomerSection from '../components/organisms/clientes/CustomerSection'
import PaymentModal from '../components/organisms/cobro/PaymentModal'
import DiscrepancyModal from '../components/organisms/inventario/DiscrepancyModal'
import QuarantineBlockedModal from '../components/organisms/inventario/QuarantineBlockedModal'
import { useCuarentena } from '../hooks/useCuarentena'
import { aplicarCuarentena, estaEnCuarentena, sonarError } from '../lib/cuarentena'
import type { CartItem, Product } from '../types'

/** Accesos del encabezado con iconos Tabler (el sistema de diseño no usa emojis como iconos). */
const ACCESOS = [
  { to: '/pickup', etiqueta: 'Pickup', Icono: IconPackageExport, titulo: 'Entregas en tienda (F7)' },
  { to: '/pedidos', etiqueta: 'Pedidos', Icono: IconFileSearch, titulo: 'Consulta de pedidos (atajo: tecla F6)' },
  { to: '/caja/cierre', etiqueta: 'Cierre de caja', Icono: IconCash, titulo: 'Cierre de caja y arqueo (F8)' },
  { to: '/cambios', etiqueta: 'Cambios', Icono: IconArrowsExchange, titulo: 'Cambio de prenda (F9)' },
  { to: '/cuarentena', etiqueta: 'Cuarentena', Icono: IconLock, titulo: 'Artículos en cuarentena (F12)' },
] as const

type PosPageProps = {
  products: Product[]
  /** Catálogo completo de la tienda, sin el filtro del buscador (lector y reporte de incidencias). */
  catalog?: Product[]
  cart: CartItem[]
  addToCart: (product: Product) => void
  increaseQuantity: (productId: string) => void
  decreaseQuantity: (productId: string) => void
  removeFromCart: (productId: string) => void
  subtotal: number
  search: string
  onSearchChange: (value: string) => void
  category: string
  categories: string[]
  onCategoryChange: (category: string) => void
}

export default function PosPage({
  products: productosFiltrados,
  catalog,
  cart,
  addToCart,
  increaseQuantity,
  decreaseQuantity,
  removeFromCart,
  subtotal,
  search,
  onSearchChange,
  category,
  categories,
  onCategoryChange,
}: PosPageProps) {
  const navigate = useNavigate()
  const caja = useCajaStore((store) => store.caja)

  const [showPaymentModal, setShowPaymentModal] = useState(false)
  const [showCustomerModal, setShowCustomerModal] = useState(false)
  const [showConfirmNuevoTicket, setShowConfirmNuevoTicket] = useState(false)
  const perfil = useAuthStore((store) => store.perfil)
  const esSupervisor = perfil?.perfilTienda === 'SUPERVISOR'
  const cliente = useCartStore((store) => store.cliente)
  const cupon = useCartStore((store) => store.cupon)
  // RF-11: totales, promociones y cupones los calcula Retail con Productos (G6), §5.4.
  const campanas = useCampanasVigentes()
  const calculo = conNombrePromocion(useTotalesCarrito(cart, cupon), campanas)
  const { totales } = calculo

  // F12 · RF-33: las prendas en cuarentena de la tienda se bloquean en el catálogo y en el lector.
  const cuarentena = useCuarentena()
  const products = useMemo(
    () => aplicarCuarentena(productosFiltrados, cuarentena.skus),
    [productosFiltrados, cuarentena.skus],
  )
  const catalogo = useMemo(
    () => aplicarCuarentena(catalog ?? productosFiltrados, cuarentena.skus),
    [catalog, productosFiltrados, cuarentena.skus],
  )
  const [bloqueada, setBloqueada] = useState<{ nombre: string; sku: string } | null>(null)
  const [showDiscrepancyModal, setShowDiscrepancyModal] = useState(false)

  const [detail, setDetail] = useState<{ product: Product; sku?: string } | null>(null)
  // F4 (UI §3.1): en pantallas angostas el carrito se abre como panel inferior desde la barra fija.
  const [carritoAbierto, setCarritoAbierto] = useState(false)
  const panelCarrito = useRef<HTMLDivElement>(null)
  const totalPrendas = getCartItemCount(cart)

  useEffect(() => {
    if (!carritoAbierto) return
    const anterior = document.activeElement as HTMLElement | null
    panelCarrito.current?.focus()
    document.body.classList.add('max-lg:overflow-hidden')
    const alPulsar = (evento: KeyboardEvent) => {
      // Con un diálogo del carrito encima (pausar, en espera, vaciar), Escape solo cierra ese diálogo.
      if (evento.key === 'Escape' && !panelCarrito.current?.querySelector('[role="dialog"]')) {
        setCarritoAbierto(false)
      }
    }
    // En captura: se evalúa antes de que el diálogo de encima se desmonte.
    document.addEventListener('keydown', alPulsar, true)
    return () => {
      document.body.classList.remove('max-lg:overflow-hidden')
      document.removeEventListener('keydown', alPulsar, true)
      anterior?.focus()
    }
  }, [carritoAbierto])

  const samples = useMemo(() => sampleBarcodes(products), [products])

  useTurnoVigente(showPaymentModal)

  // F6: la tecla F6 abre la consulta de pedidos sin dejar el teclado.
  useEffect(() => {
    const alPulsar = (evento: KeyboardEvent) => {
      if (evento.key === 'F6') {
        evento.preventDefault()
        void navigate('/pedidos')
      }
    }
    window.addEventListener('keydown', alPulsar)
    return () => window.removeEventListener('keydown', alPulsar)
  }, [navigate])

  // Escanear o hacer clic en un botón de muestra agrega la prenda DIRECTAMENTE al carrito sin abrir modal
  const scan = async (code: string) => {
    // Primero el catálogo cargado; si no conoce la etiqueta, se pregunta a Retail (G6 no envía EAN).
    const match = resolveScan(catalogo, code) ?? (await resolverCodigoBarras(catalogo, code))
    if (!match) return
    // RF-33 (CA-RF33-02): una prenda en cuarentena no entra al carrito; suena el error y se avisa.
    if (estaEnCuarentena(match.product, match.variant)) {
      sonarError()
      setBloqueada({ nombre: match.product.name, sku: match.variant?.sku ?? match.product.id })
      return
    }
    addToCart(match.variant ? productoDeVariante(match.product, match.variant) : match.product)
  }

  const iniciarNuevoTicket = () => {
    useCartStore.getState().vaciarCarrito()
    useCartStore.getState().setCliente(null)
    onSearchChange('')
    onCategoryChange('Todas')
    setShowConfirmNuevoTicket(false)
  }

  const handleNuevoTicket = () => {
    if (cart.length > 0) {
      setShowConfirmNuevoTicket(true)
    } else {
      iniciarNuevoTicket()
    }
  }

  const closeDetail = () => {
    setDetail(null)
  }

  return (
    <main className="min-h-screen bg-[var(--color-surface-cloud)] px-4 pt-6 pb-28 lg:px-8 lg:pb-6">
      {/* Solo se pide abrir caja cuando el backend confirma que no hay turno; mientras consulta
          (caja === null) no se ofrece una apertura que terminaría en 409. */}
      {caja?.estado === 'CERRADA' && <ShiftOpenModal />}
      <header className="mx-auto max-w-7xl rounded-2xl bg-[var(--color-surface-ink)] px-6 py-4 text-[var(--color-text-inverse)] shadow-lg">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--color-accent-volt)]">Inka Athletics</p>
            <h1 className="font-heading mt-1 text-3xl uppercase">Punto de venta</h1>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <UserSessionBadge />
            <Badge tone={caja === null ? 'neutral' : caja.estado === 'ABIERTA' ? 'info' : 'warning'}>
              {caja === null ? 'Consultando caja…' : caja.estado === 'ABIERTA' ? 'Caja abierta' : 'Caja cerrada'}
            </Badge>
            {caja?.estado === 'ABIERTA' && caja.fechaHoraApertura && (
              <Badge tone="brand">
                Turno desde {new Date(caja.fechaHoraApertura).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' })}
              </Badge>
            )}
            <nav aria-label="Otras pantallas del mostrador" className="flex items-center gap-2 text-xs font-semibold max-sm:order-last max-sm:w-full max-sm:overflow-x-auto max-sm:pb-1 max-sm:*:shrink-0 max-lg:*:py-2 sm:flex-wrap lg:border-l lg:border-[var(--color-border-inverse)] lg:pl-3">
              {ACCESOS.map(({ to, etiqueta, Icono, titulo }) => (
                <Link
                  key={to}
                  to={to}
                  title={titulo}
                  className="inline-flex items-center gap-2 rounded-lg bg-[var(--color-surface-ink-soft)] px-2.5 py-1 text-[var(--color-text-inverse)]/80 transition-colors hover:text-[var(--color-text-inverse)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent-signal)]"
                >
                  <Icono size={16} aria-hidden="true" />
                  {etiqueta}
                </Link>
              ))}
              {esSupervisor && (
                <Link
                  to="/inventario/actas"
                  title="Liquidación de mermas (F12)"
                  className="inline-flex items-center gap-2 rounded-lg bg-[var(--color-surface-ink-soft)] px-2.5 py-1 text-[var(--color-text-inverse)]/80 transition-colors hover:text-[var(--color-text-inverse)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent-signal)]"
                >
                  <IconFileCertificate size={16} aria-hidden="true" />
                  Actas de merma
                </Link>
              )}
              {esSupervisor && (
                <Link
                  to="/personal"
                  title="Nombrar supervisores (F1)"
                  className="inline-flex items-center gap-2 rounded-lg bg-[var(--color-surface-ink-soft)] px-2.5 py-1 text-[var(--color-text-inverse)]/80 transition-colors hover:text-[var(--color-text-inverse)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent-signal)]"
                >
                  <IconUsers size={16} aria-hidden="true" />
                  Personal
                </Link>
              )}
            </nav>
            <ControlTowerMenu />
          </div>
        </div>
      </header>

      <OfflineBanner />

      {campanas.length > 0 && (
        <div className="mx-auto mt-4 max-w-7xl">
          <PromoBanner campanas={campanas} />
        </div>
      )}

      <section className="mx-auto mt-6 max-w-7xl">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_400px] xl:grid-cols-[minmax(0,1.4fr)_420px] items-start">
          <div className="space-y-6">
            <div className="rounded-2xl border border-[var(--color-border-default)] bg-white p-4 shadow-sm">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex items-center gap-2">
                  <IconBolt className="text-[var(--color-accent-signal)]" size={18} />
                  <p className="text-sm font-semibold uppercase tracking-[0.14em] text-[var(--color-text-secondary)]">
                    Venta asistida
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" className="gap-2" onClick={() => setShowDiscrepancyModal(true)}>
                    <IconAlertTriangle size={16} aria-hidden="true" />
                    Reportar incidencia
                  </Button>
                  <Button variant="secondary" onClick={() => navigate('/pickup')}>
                    Pickup
                  </Button>
                  <Button variant="outline" onClick={() => setShowCustomerModal(true)}>
                    Clientes {cliente ? `(${cliente.nombre})` : ''}
                  </Button>
                </div>
              </div>

              <div className="mt-4 flex flex-col gap-4 lg:flex-row">
                <div className="flex-1">
                  <SearchBar value={search} onChange={onSearchChange} />
                </div>
                <Button variant="primary" onClick={handleNuevoTicket}>
                  + Nuevo ticket
                </Button>
              </div>
              <div className="mt-4">
                <CategoryFilter
                  categories={categories}
                  value={category}
                  onChange={onCategoryChange}
                />
              </div>
            </div>

            <ScannerSimulator onScan={scan} samples={samples} />

            {/* En móvil se omiten: el catálogo ya muestra los resultados y la barra fija, unidades y total. */}
            <div className="hidden gap-4 sm:grid sm:grid-cols-3">
              <StatCard icon={<IconPackage size={18} />} label="Resultados" value={products.length} tone="signal" />
              <StatCard icon={<IconClipboardList size={18} />} label="Unidades en carrito" value={totalPrendas} tone="volt" />
              <StatCard icon={<IconReceipt2 size={18} />} label="Total" value={formatCurrency(totales.totalPagar)} tone="action" />
            </div>

            <div className="rounded-2xl border border-[var(--color-border-default)] bg-white p-4 shadow-sm">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="font-heading text-2xl uppercase text-[var(--color-text-primary)]">Catálogo</h2>
                <span className="text-sm text-[var(--color-text-secondary)]">{products.length} resultados</span>
              </div>

              <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-2">
                {products.length > 0 ? (
                  products.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      onAdd={addToCart}
                      onOpen={(selected) => setDetail({ product: selected })}
                    />
                  ))
                ) : (
                  <div className="md:col-span-2">
                    <EmptyState
                      icon={<IconSearch size={24} />}
                      title="No encontramos productos"
                      description="Prueba con otro nombre, SKU o categoría."
                    />
                  </div>
                )}
              </div>
            </div>
          </div>

          <div
            ref={panelCarrito}
            tabIndex={-1}
            {...(carritoAbierto && { role: 'dialog', 'aria-modal': true, 'aria-label': 'Carrito de venta' })}
            onMouseDown={(evento) => evento.target === evento.currentTarget && setCarritoAbierto(false)}
            className={`focus:outline-none lg:sticky lg:top-6 ${
              carritoAbierto ? 'max-lg:fixed max-lg:inset-0 max-lg:z-30 max-lg:flex max-lg:items-end max-lg:bg-surface-ink/60' : 'max-lg:hidden'
            }`}
          >
            <CartPanel
              items={cart}
              subtotal={subtotal}
              onIncrease={increaseQuantity}
              onDecrease={decreaseQuantity}
              onRemove={removeFromCart}
              onProceedToPayment={() => {
                setCarritoAbierto(false)
                setShowPaymentModal(true)
              }}
              onClose={() => setCarritoAbierto(false)}
              calculo={calculo}
            />
          </div>
        </div>
      </section>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-[var(--color-border-default)] bg-white px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-lg lg:hidden">
        <Button
          variant="primary"
          aria-haspopup="dialog"
          aria-expanded={carritoAbierto}
          className="w-full gap-2 py-3"
          onClick={() => setCarritoAbierto(true)}
        >
          <IconShoppingCart size={20} aria-hidden="true" />
          <span>
            Ver carrito ({totalPrendas})
          </span>
          <span className="ml-auto text-lg font-bold tabular-nums">{formatCurrency(totales.totalPagar)}</span>
        </Button>
      </div>

      {detail ? (
        <ProductDetailModal
          product={detail.product}
          initialSku={detail.sku}
          onAdd={addToCart}
          onClose={closeDetail}
        />
      ) : null}

      {showPaymentModal && caja?.estado === 'ABIERTA' && caja.turnoId && caja.terminalPos && (
        <PaymentModal
          total={totales.totalPagar}
          cliente={
            cliente
              ? {
                  id: cliente.id || cliente.numeroDocumento,
                  nombre: cliente.nombre,
                  tipoDocumento: cliente.tipoDocumento,
                  numeroDocumento: cliente.numeroDocumento,
                }
              : {
                  id: 'sin-doc',
                  nombre: 'Cliente General Mostrador',
                  tipoDocumento: 'SIN_DOCUMENTO',
                  numeroDocumento: '',
                }
          }
          items={cart.map((item) => ({
            sku: skuDeLinea(item),
            nombre: item.product.name,
            talla: item.product.variants?.[0]?.size || 'U',
            color: item.product.variants?.[0]?.color || 'Estándar',
            cantidad: item.quantity,
            precioUnitario: precioDeCobro(item, calculo.lineas),
          }))}
          vendedor={perfil?.codigoVendedor || 'VEN-001'}
          turnoId={caja.turnoId}
          terminalPos={caja.terminalPos}
          cupon={cupon || undefined}
          evaluacionId={calculo.evaluacionId}
          onClose={() => setShowPaymentModal(false)}
          onVentaConfirmada={() => {
            setShowPaymentModal(false)
            useCartStore.getState().vaciarCarrito()
          }}
        />
      )}

      {bloqueada && (
        <QuarantineBlockedModal nombre={bloqueada.nombre} sku={bloqueada.sku} onClose={() => setBloqueada(null)} />
      )}

      {showDiscrepancyModal && (
        <DiscrepancyModal
          products={catalogo}
          onClose={() => setShowDiscrepancyModal(false)}
          onReportada={() => void cuarentena.recargar()}
        />
      )}

      {showCustomerModal && (
        <Modal title="Identificación de Cliente" onClose={() => setShowCustomerModal(false)}>
          <CustomerSection
            cliente={cliente}
            onAsociarCliente={(c) => {
              useCartStore.getState().setCliente(c)
              setShowCustomerModal(false)
            }}
          />
        </Modal>
      )}

      {showConfirmNuevoTicket && (
        <ConfirmDialog
          title="¿Iniciar nuevo ticket?"
          confirmLabel="Iniciar nuevo ticket"
          confirmVariant="primary"
          onConfirm={iniciarNuevoTicket}
          onCancel={() => setShowConfirmNuevoTicket(false)}
        >
          <p className="text-sm text-[var(--color-text-secondary)]">
            El carrito actual contiene productos. Si inicias un nuevo ticket se vaciará el carrito y se restablecerá el cliente.
          </p>
        </ConfirmDialog>
      )}
    </main>
  )
}
