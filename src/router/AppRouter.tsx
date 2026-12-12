import { Routes, Route, Navigate, useNavigate } from 'react-router-dom'
import LoginPage from '../pages/LoginPage'
import PosPage from '../pages/PosPage'
import PickupPage from '../pages/PickupPage'
import CashClosePage from '../pages/CashClosePage'
import ReceiptPage from '../pages/ReceiptPage'
import ExchangePage from '../pages/ExchangePage'
import MermasPage from '../pages/MermasPage'
import PersonalPage from '../pages/PersonalPage'
import OrdersHistoryPage from '../pages/OrdersHistoryPage'
import QuarantinePage from '../pages/QuarantinePage'
import type { CartItem, Product } from '../types'
import ProtectedRoute from './ProtectedRoute'

type AppRouterProps = {
  isAuthenticated: boolean
  onLogin: () => void
  products: Product[]
  /** Catálogo completo, sin el filtro de búsqueda del POS (F12 identifica la prenda sobre él). */
  catalog: Product[]
  cart: CartItem[]
  addToCart: (product: Product) => void
  increaseQuantity: (productId: string) => void
  decreaseQuantity: (productId: string) => void
  removeFromCart: (productId: string) => void
  subtotal: number
  search: string
  onSearchChange: (search: string) => void
  category: string
  categories: string[]
  onCategoryChange: (category: string) => void
}

export default function AppRouter(props: AppRouterProps) {
  const navigate = useNavigate()

  const handleLogin = () => {
    props.onLogin()
    navigate('/pos')
  }

  return (
    <Routes>
      <Route
        path="/login"
        element={<LoginPage onLogin={handleLogin} />}
      />
      {/* Todas las pantallas del mostrador exigen una sesión activa: un solo guardián las protege. */}
      <Route element={<ProtectedRoute />}>
        <Route
          path="/pos"
          element={
            <PosPage
              products={props.products}
              catalog={props.catalog}
              cart={props.cart}
              addToCart={props.addToCart}
              increaseQuantity={props.increaseQuantity}
              decreaseQuantity={props.decreaseQuantity}
              removeFromCart={props.removeFromCart}
              subtotal={props.subtotal}
              search={props.search}
              onSearchChange={props.onSearchChange}
              category={props.category}
              categories={props.categories}
              onCategoryChange={props.onCategoryChange}
            />
          }
        />
        <Route path="/pickup" element={<PickupPage />} />
        <Route path="/caja/cierre" element={<CashClosePage />} />
        <Route path="/pos/comprobante" element={<ReceiptPage />} />
        <Route path="/cambios" element={<ExchangePage />} />
        <Route path="/pedidos" element={<OrdersHistoryPage />} />
        <Route path="/cuarentena" element={<QuarantinePage products={props.catalog} />} />
        {/* RF-34: el acta de merma la emite solo el supervisor (contrato §5.12). */}
        <Route element={<ProtectedRoute rolesPermitidos={['SUPERVISOR']} />}>
          <Route path="/inventario/actas" element={<MermasPage />} />
          {/* RF-02: el supervisor decide quién más lo es (contrato §5.1.1). */}
          <Route path="/personal" element={<PersonalPage />} />
        </Route>
      </Route>
      <Route path="/" element={<Navigate to={props.isAuthenticated ? "/pos" : "/login"} replace />} />
      <Route path="*" element={<Navigate to={props.isAuthenticated ? "/pos" : "/login"} replace />} />
    </Routes>
  )
}
