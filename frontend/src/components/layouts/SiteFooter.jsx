import { Link } from 'react-router-dom';
import { ArrowUpRight, Store } from 'lucide-react';
import { useAuthStore } from '../../store/authStore';

function FooterLink({ to, children }) {
  return (
    <li>
      <Link to={to} className="text-sm text-slate-400 transition-colors hover:text-white">
        {children}
      </Link>
    </li>
  );
}

export default function SiteFooter() {
  const user = useAuthStore((state) => state.user);

  return (
    <footer className="border-t border-brand-900 bg-brand-950 text-slate-300">
      <div className="mx-auto grid w-full max-w-7xl gap-10 px-4 py-12 sm:grid-cols-2 sm:px-6 lg:grid-cols-[1.4fr_1fr_1fr_1fr] lg:px-8">
        <div>
          <Link to="/" className="inline-flex items-center gap-2.5" aria-label="Hamro Naya Bazar home">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-500 text-brand-950">
              <Store className="h-5 w-5" strokeWidth={2.4} aria-hidden="true" />
            </span>
            <span className="text-lg font-extrabold tracking-tight text-white">
              Hamro <span className="text-brand-300">Naya Bazar</span>
            </span>
          </Link>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-slate-400">
            A trusted local marketplace for buying and selling quality secondhand goods. Give good
            things a second life.
          </p>
          <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-brand-800 bg-brand-900/60 px-3 py-1.5 text-xs font-semibold text-brand-200">
            <span className="h-1.5 w-1.5 rounded-full bg-brand-400" aria-hidden="true" />
            Buy local. Sell simply.
          </div>
        </div>

        <div>
          <h2 className="text-xs font-bold uppercase tracking-[0.16em] text-brand-300">Marketplace</h2>
          <ul className="mt-4 space-y-2.5">
            <FooterLink to="/products">Browse all products</FooterLink>
            <FooterLink to="/categories">Shop by category</FooterLink>
            <FooterLink to="/products?sort=popular">Popular right now</FooterLink>
            <FooterLink to="/products?sort=price-asc">Best value finds</FooterLink>
          </ul>
        </div>

        <div>
          <h2 className="text-xs font-bold uppercase tracking-[0.16em] text-brand-300">Your bazaar</h2>
          <ul className="mt-4 space-y-2.5">
            {!user || user.role === 'USER' ? (
              <>
                <FooterLink to="/wishlist">Wishlist</FooterLink>
                <FooterLink to="/cart">Shopping cart</FooterLink>
              </>
            ) : null}
            <FooterLink to="/account">Your account</FooterLink>
            {user?.role === 'SALESPERSON' ? (
              <FooterLink to="/seller">Seller dashboard</FooterLink>
            ) : user?.role === 'ADMIN' ? (
              <FooterLink to="/admin">Admin dashboard</FooterLink>
            ) : null}
          </ul>
        </div>

        <div>
          <h2 className="text-xs font-bold uppercase tracking-[0.16em] text-brand-300">
            {user ? 'Account' : 'Get started'}
          </h2>
          <ul className="mt-4 space-y-2.5">
            {user ? (
              <>
                <FooterLink to={user.role === 'ADMIN' ? '/admin' : user.role === 'SALESPERSON' ? '/seller' : '/account'}>
                  Open workspace
                </FooterLink>
                <FooterLink to="/products">Keep browsing</FooterLink>
              </>
            ) : (
              <>
                <FooterLink to="/login">Sign in</FooterLink>
                <FooterLink to="/register">Create an account</FooterLink>
                <FooterLink to="/register/salesperson">Become a seller</FooterLink>
              </>
            )}
          </ul>
          {user?.role === 'SALESPERSON' ? (
            <Link
              to="/seller"
              className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-300 transition-colors hover:text-white"
            >
              Manage your store
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          ) : null}
        </div>
      </div>

      <div className="border-t border-brand-900">
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-1 px-4 py-5 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <span>© {new Date().getFullYear()} Hamro Naya Bazar. All rights reserved.</span>
          <span>Quality secondhand finds from local sellers.</span>
        </div>
      </div>
    </footer>
  );
}
