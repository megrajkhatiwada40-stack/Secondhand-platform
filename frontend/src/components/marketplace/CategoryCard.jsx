import { Link } from 'react-router-dom';
import { ArrowUpRight, FolderTree, Store } from 'lucide-react';
import SafeImage from '../ui/SafeImage';
import { getCategoryListingCount } from '../../lib/marketplace';

export default function CategoryCard({ category }) {
  const childrenCount = category.children?.length || 0;
  const productCount = getCategoryListingCount(category);

  return (
    <Link
      to={`/categories/${category.slug}`}
      className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-lift"
    >
      <div className="relative aspect-[16/10] overflow-hidden bg-slate-100">
        {category.imageUrl ? (
          <SafeImage
            src={category.imageUrl}
            alt={category.name}
            className="transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          <span className="flex h-full w-full items-center justify-center bg-gradient-to-br from-brand-50 to-accent-50 text-brand-700">
            <Store className="h-10 w-10" aria-hidden="true" />
          </span>
        )}
        <span className="absolute right-3 top-3 inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/95 text-brand-700 shadow-sm transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5">
          <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
        </span>
      </div>
      <div className="flex flex-1 flex-col p-4">
        <h3 className="font-bold text-slate-900 transition-colors group-hover:text-brand-700">
          {category.name}
        </h3>
        {category.description ? (
          <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-slate-600">{category.description}</p>
        ) : null}
        <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-4 text-xs font-medium text-slate-500">
          <span>{productCount} listing{productCount === 1 ? '' : 's'}</span>
          {childrenCount > 0 ? (
            <span className="inline-flex items-center gap-1">
              <FolderTree className="h-3.5 w-3.5" aria-hidden="true" />
              {childrenCount} subcategor{childrenCount === 1 ? 'y' : 'ies'}
            </span>
          ) : null}
        </div>
      </div>
    </Link>
  );
}
