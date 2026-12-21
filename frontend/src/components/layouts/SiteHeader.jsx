import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  Bell,
  Heart,
  LayoutGrid,
  LogIn,
  LogOut,
  Menu,
  MessageCircle,
  Package,
  ShieldCheck,
  ShoppingCart,
  Store,
  UserRound,
  UserPlus,
  X,
} from 'lucide-react';
import Avatar from '../ui/Avatar';
import Button, { buttonClasses } from '../ui/Button';
import Logo from '../ui/Logo';
import { cx } from '../../lib/cx';
import { ROLE_LABELS } from '../../lib/roles';
import { useAuthStore } from '../../store/authStore';
import { useMarketplaceStore } from '../../store/marketplaceStore';
import { useNotificationStore } from '../../store/notificationStore';

const NAV_LINKS = [
  { to: '/', label: 'Home', end: true },
  { to: '/products', label: 'Shop', icon: LayoutGrid },
  { to: '/categories', label: 'Categories', icon: Store },
];

function navLinkClass({ isActive }) {
  return cx(
    'inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition-colors',
    isActive ? 'bg-brand-50 text-brand-800' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
  );
}

function CountBadge({ count }) {
  if (!count) return null;
  return (
    <span className="absolute -right-1.5 -top-1.5 inline-flex min-w-4 items-center justify-center rounded-full bg-accent-500 px-1 text-[10px] font-bold leading-4 text-white ring-2 ring-white">
      {count > 99 ? '99+' : count}
    </span>
  );
}

export default function SiteHeader() {
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const wishlistCount = useMarketplaceStore((state) => state.wishlistProductIds.length);
  const cartCount = useMarketplaceStore((state) => state.cart?.summary?.itemCount || 0);
  const unreadCount = useNotificationStore((state) => state.unreadCount);
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname, location.search]);

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    await logout();
    setLoggingOut(false);
  };

  const accountHome = user
    ? user.role === 'ADMIN'
      ? '/admin'
      : user.role === 'SALESPERSON'
        ? '/seller'
        : '/account'
    : '/login';

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 shadow-sm backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-7xl items-center gap-4 px-4 sm:px-6 lg:px-8">
        <Logo to="/" />

        <nav className="ml-4 hidden items-center gap-1 lg:flex" aria-label="Marketplace navigation">
          {NAV_LINKS.map((link) => (
            <NavLink key={link.to} to={link.to} end={link.end} className={navLinkClass}>
              {link.label}
            </NavLink>
          ))}
        </nav>

        <div className="ml-auto hidden items-center gap-2 md:flex">
          {user?.role === 'USER' ? (
            <>
              <Link
                to="/account/messages"
                className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-slate-100 hover:text-brand-700"
                aria-label="Messages"
              >
                <MessageCircle className="h-5 w-5" aria-hidden="true" />
              </Link>
              <Link
                to="/account/notifications"
                className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-slate-100 hover:text-brand-700"
                aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`}
              >
                <Bell className="h-5 w-5" aria-hidden="true" />
                <CountBadge count={unreadCount} />
              </Link>
              <Link
                to="/wishlist"
                className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-slate-100 hover:text-rose-600"
                aria-label={`Wishlist${wishlistCount ? `, ${wishlistCount} saved` : ''}`}
              >
                <Heart className="h-5 w-5" aria-hidden="true" />
                <CountBadge count={wishlistCount} />
              </Link>
              <Link
                to="/cart"
                className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-slate-100 hover:text-brand-700"
                aria-label={`Cart${cartCount ? `, ${cartCount} items` : ''}`}
              >
                <ShoppingCart className="h-5 w-5" aria-hidden="true" />
                <CountBadge count={cartCount} />
              </Link>
            </>
          ) : null}

          {user ? (
            <>
              <Link
                to={accountHome}
                className="flex items-center gap-2.5 rounded-xl px-2 py-1.5 transition-colors hover:bg-slate-100"
              >
                <Avatar size="sm" name={user.fullName} src={user.avatarUrl} />
                <span className="hidden text-left leading-tight xl:block">
                  <span className="block max-w-[130px] truncate text-sm font-semibold text-slate-800">
                    {user.fullName}
                  </span>
                  <span className="block text-xs text-slate-500">{ROLE_LABELS[user.role] || user.role}</span>
                </span>
              </Link>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleLogout}
                loading={loggingOut}
                loadingText="Signing out…"
                aria-label="Sign out"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
              </Button>
            </>
          ) : (
            <>
              <Link to="/register/salesperson" className={buttonClasses({ variant: 'ghost', size: 'sm' })}>
                <Store className="h-4 w-4" aria-hidden="true" />
                Sell with us
              </Link>
              <Link to="/login" className={buttonClasses({ variant: 'secondary', size: 'sm' })}>
                Sign in
              </Link>
              <Link to="/register" className={buttonClasses({ variant: 'primary', size: 'sm' })}>
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                Join free
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((open) => !open)}
          className="ml-auto inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 lg:hidden"
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={mobileOpen}
          aria-controls="marketplace-mobile-navigation"
        >
          {mobileOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
        </button>
      </div>

      {mobileOpen ? (
        <div
          id="marketplace-mobile-navigation"
          className="max-h-[calc(100vh-4rem)] overflow-y-auto border-t border-slate-200 bg-white px-4 py-4 lg:hidden"
        >
          <nav className="space-y-1" aria-label="Mobile marketplace navigation">
            {NAV_LINKS.map((link) => (
              <NavLink key={link.to} to={link.to} end={link.end} className={navLinkClass}>
                {link.label}
              </NavLink>
            ))}
            {user?.role === 'USER' ? (
              <>
                <NavLink to="/account" end className={navLinkClass}>
                  <UserRound className="h-4 w-4" aria-hidden="true" />
                  My dashboard
                </NavLink>
                <NavLink to="/account/orders" className={navLinkClass}>
                  <Package className="h-4 w-4" aria-hidden="true" />
                  Orders
                </NavLink>
                <NavLink to="/account/messages" className={navLinkClass}>
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  Messages
                </NavLink>
                <NavLink to="/account/notifications" className={navLinkClass}>
                  <Bell className="h-4 w-4" aria-hidden="true" />
                  Notifications {unreadCount ? `(${unreadCount})` : ''}
                </NavLink>
                <NavLink to="/wishlist" className={navLinkClass}>
                  <Heart className="h-4 w-4" aria-hidden="true" />
                  Wishlist {wishlistCount ? `(${wishlistCount})` : ''}
                </NavLink>
                <NavLink to="/cart" className={navLinkClass}>
                  <ShoppingCart className="h-4 w-4" aria-hidden="true" />
                  Cart {cartCount ? `(${cartCount})` : ''}
                </NavLink>
              </>
            ) : null}
          </nav>

          {user ? (
            <div className="mt-4 border-t border-slate-200 pt-4">
              <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-3">
                <Avatar name={user.fullName} src={user.avatarUrl} />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900">{user.fullName}</p>
                  <p className="truncate text-xs text-slate-500">{ROLE_LABELS[user.role] || user.role}</p>
                </div>
              </div>
              <div className="mt-3 grid gap-2">
                <Link to="/account" className={buttonClasses({ variant: 'secondary', className: 'w-full' })}>
                  <UserRound className="h-4 w-4" aria-hidden="true" />
                  Account
                </Link>
                {user.role === 'SALESPERSON' ? (
                  <Link to="/seller" className={buttonClasses({ variant: 'secondary', className: 'w-full' })}>
                    <Store className="h-4 w-4" aria-hidden="true" />
                    Seller dashboard
                  </Link>
                ) : null}
                {user.role === 'ADMIN' ? (
                  <Link to="/admin" className={buttonClasses({ variant: 'secondary', className: 'w-full' })}>
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    Admin dashboard
                  </Link>
                ) : null}
                <Button variant="secondary" onClick={handleLogout} loading={loggingOut} className="w-full">
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  Sign out
                </Button>
              </div>
            </div>
          ) : (
            <div className="mt-4 grid gap-2 border-t border-slate-200 pt-4">
              <Link to="/login" className={buttonClasses({ variant: 'secondary', className: 'w-full' })}>
                <LogIn className="h-4 w-4" aria-hidden="true" />
                Sign in
              </Link>
              <Link to="/register" className={buttonClasses({ variant: 'primary', className: 'w-full' })}>
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                Create an account
              </Link>
              <Link to="/register/salesperson" className={buttonClasses({ variant: 'ghost', className: 'w-full' })}>
                <Store className="h-4 w-4" aria-hidden="true" />
                Sell with us
              </Link>
            </div>
          )}
        </div>
      ) : null}
    </header>
  );
}
