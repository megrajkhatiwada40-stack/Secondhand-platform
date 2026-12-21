import { Link } from 'react-router-dom';
import Breadcrumbs from '../components/ui/Breadcrumbs';
import ProductListing from '../components/marketplace/ProductListing';

export default function ProductsPage() {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-7 sm:px-6 lg:px-8 lg:py-10">
      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'Shop' }]} />
      <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-700">Marketplace</p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
            Browse secondhand finds
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600">
            Search and filter quality pre-loved products from approved local sellers.
          </p>
        </div>
        <Link
          to="/categories"
          className="inline-flex shrink-0 items-center gap-2 text-sm font-bold text-brand-700 transition-colors hover:text-brand-900"
        >
          Browse categories
        </Link>
      </div>
      <ProductListing className="mt-7" />
    </div>
  );
}
