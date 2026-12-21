import { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import Alert from './components/ui/Alert';
import Button from './components/ui/Button';
import Logo from './components/ui/Logo';
import { ToastProvider } from './components/ui/ToastProvider';
import AppLayout from './components/layouts/AppLayout';
import MarketplaceLayout from './components/layouts/MarketplaceLayout';
import ProtectedRoute from './components/routing/ProtectedRoute';
import PublicOnlyRoute from './components/routing/PublicOnlyRoute';
import RoleRoute from './components/routing/RoleRoute';
import RealtimeBridge from './components/realtime/RealtimeBridge';
import CustomerAccountLayout from './components/customer/CustomerAccountLayout';
import SellerLayout from './components/seller/SellerLayout';
import { useAuthStore } from './store/authStore';
import { useMarketplaceStore } from './store/marketplaceStore';
import { useNotificationStore } from './store/notificationStore';

const AccountPage = lazy(() => import('./pages/AccountPage'));
const AddressesPage = lazy(() => import('./pages/AddressesPage'));
const AdminAnalyticsPage = lazy(() => import('./pages/AdminAnalyticsPage'));
const AdminAuditLogsPage = lazy(() => import('./pages/AdminAuditLogsPage'));
const AdminCategoriesPage = lazy(() => import('./pages/AdminCategoriesPage'));
const AdminHomePage = lazy(() => import('./pages/AdminHomePage'));
const AdminOrderDetailPage = lazy(() => import('./pages/AdminOrderDetailPage'));
const AdminOrdersPage = lazy(() => import('./pages/AdminOrdersPage'));
const AdminProductDetailPage = lazy(() => import('./pages/AdminProductDetailPage'));
const AdminProductsPage = lazy(() => import('./pages/AdminProductsPage'));
const AdminRefundsPage = lazy(() => import('./pages/AdminRefundsPage'));
const AdminReportsPage = lazy(() => import('./pages/AdminReportsPage'));
const AdminReviewsPage = lazy(() => import('./pages/AdminReviewsPage'));
const AdminSellerDetailPage = lazy(() => import('./pages/AdminSellerDetailPage'));
const AdminSellersPage = lazy(() => import('./pages/AdminSellersPage'));
const AdminSettingsPage = lazy(() => import('./pages/AdminSettingsPage'));
const AdminUserDetailPage = lazy(() => import('./pages/AdminUserDetailPage'));
const AdminUsersPage = lazy(() => import('./pages/AdminUsersPage'));
const AdminWorkspaceLayout = lazy(() => import('./components/admin/AdminLayout'));
const CartPage = lazy(() => import('./pages/CartPage'));
const CategoriesPage = lazy(() => import('./pages/CategoriesPage'));
const CategoryPage = lazy(() => import('./pages/CategoryPage'));
const CheckoutPage = lazy(() => import('./pages/CheckoutPage'));
const CustomerDashboardPage = lazy(() => import('./pages/CustomerDashboardPage'));
const CustomerProfilePage = lazy(() => import('./pages/CustomerProfilePage'));
const HomePage = lazy(() => import('./pages/HomePage'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const MessagesPage = lazy(() => import('./pages/MessagesPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));
const NotificationsPage = lazy(() => import('./pages/NotificationsPage'));
const OrderDetailPage = lazy(() => import('./pages/OrderDetailPage'));
const OrdersPage = lazy(() => import('./pages/OrdersPage'));
const ProductDetailPage = lazy(() => import('./pages/ProductDetailPage'));
const ProductsPage = lazy(() => import('./pages/ProductsPage'));
const RegisterPage = lazy(() => import('./pages/RegisterPage'));
const SalespersonPage = lazy(() => import('./pages/SalespersonPage'));
const SalespersonRegisterPage = lazy(() => import('./pages/SalespersonRegisterPage'));
const SellerDashboardPage = lazy(() => import('./pages/SellerDashboardPage'));
const SellerEarningsPage = lazy(() => import('./pages/SellerEarningsPage'));
const SellerOrderDetailPage = lazy(() => import('./pages/SellerOrderDetailPage'));
const SellerOrdersPage = lazy(() => import('./pages/SellerOrdersPage'));
const SellerProductFormPage = lazy(() => import('./pages/SellerProductFormPage'));
const SellerProductsPage = lazy(() => import('./pages/SellerProductsPage'));
const SellerProfilePage = lazy(() => import('./pages/SellerProfilePage'));
const WishlistPage = lazy(() => import('./pages/WishlistPage'));

function BootScreen() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-auth-pattern px-6 text-center">
      <Logo to={null} />
      <Loader2 className="mt-8 h-6 w-6 animate-spin text-brand-700" aria-hidden="true" />
      <p className="mt-3 text-sm font-medium text-slate-500" role="status">
        Preparing your bazaar…
      </p>
    </div>
  );
}

function BootErrorScreen({ message, onRetry }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-auth-pattern px-6 py-10">
      <div className="w-full max-w-md animate-fade-up">
        <div className="flex justify-center">
          <Logo to={null} />
        </div>
        <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-card sm:p-7">
          <h1 className="text-xl font-bold text-slate-900">We couldn&apos;t start the app</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            We were unable to restore your session. Check your connection and try again.
          </p>
          {message ? (
            <Alert variant="error" className="mt-5">
              {message}
            </Alert>
          ) : null}
          <Button className="mt-6 w-full" size="lg" onClick={onRetry}>
            Try again
          </Button>
        </div>
      </div>
    </div>
  );
}

function RouteFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-auth-pattern" role="status">
      <Loader2 className="h-6 w-6 animate-spin text-brand-700" aria-hidden="true" />
      <span className="sr-only">Loading page…</span>
    </div>
  );
}

export default function App() {
  const initialize = useAuthStore((state) => state.initialize);
  const initialized = useAuthStore((state) => state.initialized);
  const bootError = useAuthStore((state) => state.bootError);
  const user = useAuthStore((state) => state.user);

  const loadWishlist = useMarketplaceStore((state) => state.loadWishlist);
  const loadCart = useMarketplaceStore((state) => state.loadCart);
  const resetMarketplace = useMarketplaceStore((state) => state.resetMarketplace);
  const loadNotifications = useNotificationStore((state) => state.load);
  const resetNotifications = useNotificationStore((state) => state.reset);

  useEffect(() => {
    initialize();
  }, [initialize]);

  useEffect(() => {
    if (!initialized) return;
    if (user?.role === 'USER') {
      loadWishlist();
      loadCart();
      loadNotifications();
    } else {
      resetMarketplace();
      if (user?.role === 'SALESPERSON' || user?.role === 'ADMIN') loadNotifications();
      else resetNotifications();
    }
  }, [
    initialized,
    user?.id,
    user?.role,
    loadWishlist,
    loadCart,
    loadNotifications,
    resetMarketplace,
    resetNotifications,
  ]);

  if (!initialized) return <BootScreen />;
  if (bootError) return <BootErrorScreen message={bootError} onRetry={() => initialize(true)} />;

  return (
    <BrowserRouter>
      <ToastProvider>
        <RealtimeBridge />
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route element={<MarketplaceLayout />}>
              <Route path="/" element={<HomePage />} />
              <Route path="/products" element={<ProductsPage />} />
              <Route path="/products/:id" element={<ProductDetailPage />} />
              <Route path="/categories" element={<CategoriesPage />} />
              <Route path="/categories/:identifier" element={<CategoryPage />} />
              <Route path="/salespeople/:id" element={<SalespersonPage />} />
            </Route>

            <Route element={<PublicOnlyRoute />}>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/register/salesperson" element={<SalespersonRegisterPage />} />
            </Route>

            <Route element={<ProtectedRoute />}>
              <Route element={<MarketplaceLayout />}>
                <Route element={<RoleRoute allowedRoles={['USER']} />}>
                  <Route path="/wishlist" element={<WishlistPage />} />
                  <Route path="/cart" element={<CartPage />} />
                  <Route path="/checkout" element={<CheckoutPage />} />
                  <Route path="/account" element={<CustomerAccountLayout />}>
                    <Route index element={<CustomerDashboardPage />} />
                    <Route path="profile" element={<CustomerProfilePage />} />
                    <Route path="addresses" element={<AddressesPage />} />
                    <Route path="orders" element={<OrdersPage />} />
                    <Route path="orders/:id" element={<OrderDetailPage />} />
                    <Route path="messages" element={<MessagesPage />} />
                    <Route path="messages/:conversationId" element={<MessagesPage />} />
                    <Route path="notifications" element={<NotificationsPage />} />
                  </Route>
                </Route>
              </Route>

              <Route element={<AppLayout />}>
                <Route element={<RoleRoute allowedRoles={['SALESPERSON', 'ADMIN']} />}>
                  <Route path="/account" element={<AccountPage />} />
                </Route>

                <Route element={<RoleRoute allowedRoles={['SALESPERSON']} />}>
                  <Route path="/seller" element={<SellerLayout />}>
                    <Route index element={<SellerDashboardPage />} />
                    <Route path="products" element={<SellerProductsPage />} />
                    <Route path="products/new" element={<SellerProductFormPage />} />
                    <Route path="products/:id" element={<SellerProductFormPage />} />
                    <Route path="orders" element={<SellerOrdersPage />} />
                    <Route path="orders/:id" element={<SellerOrderDetailPage />} />
                    <Route path="earnings" element={<SellerEarningsPage />} />
                    <Route path="messages" element={<MessagesPage />} />
                    <Route path="messages/:conversationId" element={<MessagesPage />} />
                    <Route path="notifications" element={<NotificationsPage />} />
                    <Route path="profile" element={<SellerProfilePage />} />
                  </Route>
                </Route>

                <Route element={<RoleRoute allowedRoles={['ADMIN']} />}>
                  <Route path="/admin" element={<AdminWorkspaceLayout />}>
                    <Route index element={<AdminHomePage />} />
                    <Route path="users" element={<AdminUsersPage />} />
                    <Route path="users/:id" element={<AdminUserDetailPage />} />
                    <Route path="sellers" element={<AdminSellersPage />} />
                    <Route path="sellers/:id" element={<AdminSellerDetailPage />} />
                    <Route path="products" element={<AdminProductsPage />} />
                    <Route path="products/:id" element={<AdminProductDetailPage />} />
                    <Route path="orders" element={<AdminOrdersPage />} />
                    <Route path="orders/:id" element={<AdminOrderDetailPage />} />
                    <Route path="refunds" element={<AdminRefundsPage />} />
                    <Route path="categories" element={<AdminCategoriesPage />} />
                    <Route path="reviews" element={<AdminReviewsPage />} />
                    <Route path="reports" element={<AdminReportsPage />} />
                    <Route path="analytics" element={<AdminAnalyticsPage />} />
                    <Route path="settings" element={<AdminSettingsPage />} />
                    <Route path="notifications" element={<NotificationsPage />} />
                    <Route path="audit-logs" element={<AdminAuditLogsPage />} />
                  </Route>
                </Route>
              </Route>
            </Route>

            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Suspense>
      </ToastProvider>
    </BrowserRouter>
  );
}
