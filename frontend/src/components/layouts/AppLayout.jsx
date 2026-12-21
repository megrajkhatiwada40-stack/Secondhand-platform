import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  Heart,
  LogOut,
  Menu,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Store,
  UserRound,
  X,
} from 'lucide-react';
import Avatar from '../ui/Avatar';
import Button from '../ui/Button';
import Logo from '../ui/Logo';
import { cx } from '../../lib/cx';
import { ROLE_LABELS, getHomePath } from '../../lib/roles';
import { useAuthStore } from '../../store/authStore';

function navLinksFor(user) {
  const links = [{ to: '/account', label: 'Account', icon: UserRound }];
  if (user?.role === 'USER') {
    links.push({ to: '/wishlist', label: 'Wishlist', icon: Heart });
    links.push({ to: '/cart', label: 'Cart', icon: ShoppingCart });
  }
  if (user?.role === 'SALESPERSON') {
    links.push({ to: '/seller', label: 'Seller dashboard', icon: Store });
  }
  if (user?.role === 'ADMIN') {
    links.push({ to: '/admin', label: 'Admin dashboard', icon: ShieldCheck });
  }
  links.push({ to: '/products', label: 'Shop', icon: ShoppingBag });
  return links;
}

function navLinkClass({ isActive }) {
  return cx(
    'inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition-colors',
    isActive ? 'bg-brand-50 text-brand-800' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
  );
}

export default function AppLayout() {
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    await logout();
  };

  if (!user) return null;

  const links = navLinksFor(user);
  const homePath = getHomePath(user.role);
  const containerWidth = user.role === 'ADMIN' ? 'max-w-[1400px]' : 'max-w-6xl';

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-brand-800 focus:shadow-lg"
      >
        Skip to main content
      </a>

      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur">
        <div className={cx('mx-auto flex h-16 w-full items-center justify-between gap-4 px-4 sm:px-6 lg:px-8', containerWidth)}>
          <Logo to={homePath} />

          <nav className="hidden items-center gap-1 md:flex" aria-label="Main navigation">
            {links.map((link) => (
              <NavLink key={link.to} to={link.to} className={navLinkClass}>
                <link.icon className="h-4 w-4" aria-hidden="true" />
                {link.label}
              </NavLink>
            ))}
          </nav>

          <div className="hidden items-center gap-3 md:flex">
            <Link
              to="/account"
              className="flex items-center gap-2.5 rounded-xl px-2 py-1.5 transition-colors hover:bg-slate-100"
            >
              <Avatar size="sm" name={user.fullName} src={user.avatarUrl} />
              <span className="leading-tight">
                <span className="block max-w-[150px] truncate text-sm font-semibold text-slate-800">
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
              Sign out
            </Button>
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((open) => !open)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 md:hidden"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            aria-controls="mobile-navigation"
          >
            {mobileOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
          </button>
        </div>

        {mobileOpen ? (
          <div id="mobile-navigation" className="border-t border-slate-200 bg-white px-4 py-4 md:hidden">
            <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-3">
              <Avatar name={user.fullName} src={user.avatarUrl} />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-900">{user.fullName}</p>
                <p className="truncate text-xs text-slate-500">
                  {ROLE_LABELS[user.role] || user.role} · {user.email}
                </p>
              </div>
            </div>
            <nav className="mt-3 space-y-1" aria-label="Mobile navigation">
              {links.map((link) => (
                <NavLink key={link.to} to={link.to} className={navLinkClass}>
                  <link.icon className="h-4 w-4" aria-hidden="true" />
                  {link.label}
                </NavLink>
              ))}
            </nav>
            <Button
              variant="secondary"
              onClick={handleLogout}
              loading={loggingOut}
              loadingText="Signing out…"
              className="mt-3 w-full"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              Sign out
            </Button>
          </div>
        ) : null}
      </header>

      <main id="main-content" className={cx('mx-auto w-full flex-1 px-4 py-8 sm:px-6 lg:px-8 lg:py-10', containerWidth)}>
        <Outlet />
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className={cx('mx-auto flex w-full flex-col gap-1 px-4 py-5 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8', containerWidth)}>
          <span>© {new Date().getFullYear()} Hamro Naya Bazar</span>
          <span>Buy local. Sell simply.</span>
        </div>
      </footer>
    </div>
  );
}
