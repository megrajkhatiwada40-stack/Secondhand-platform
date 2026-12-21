import { Link } from 'react-router-dom';
import { BadgeCheck, MapPin, Package, Star } from 'lucide-react';
import Avatar from '../ui/Avatar';

export default function SalespersonCard({ salesperson }) {
  const profile = salesperson.profile || {};
  const stats = salesperson.stats || {};
  const name = profile.businessName || salesperson.fullName;

  return (
    <Link
      to={`/salespeople/${salesperson.id}`}
      className="group flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-lift"
    >
      <div className="flex items-start gap-4">
        <Avatar name={salesperson.fullName} src={salesperson.avatarUrl} size="lg" />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="line-clamp-2 font-bold leading-snug text-slate-900 transition-colors group-hover:text-brand-700">
              {name}
            </h3>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-bold text-brand-700">
              <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Verified
            </span>
          </div>
          <p className="mt-0.5 text-xs font-medium text-slate-500">{salesperson.fullName}</p>
          {profile.city ? (
            <p className="mt-1.5 inline-flex items-center gap-1 text-xs text-slate-500">
              <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
              {profile.city}
            </p>
          ) : null}
        </div>
      </div>

      {profile.description ? (
        <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-slate-600">{profile.description}</p>
      ) : null}

      <div className="mt-auto grid grid-cols-3 gap-2 border-t border-slate-100 pt-4 text-center">
        <div>
          <p className="inline-flex items-center gap-1 text-sm font-bold text-slate-900">
            <Package className="h-3.5 w-3.5 text-brand-600" aria-hidden="true" />
            {Number(stats.activeListings) || 0}
          </p>
          <p className="mt-0.5 text-[11px] font-medium text-slate-500">Listings</p>
        </div>
        <div>
          <p className="inline-flex items-center gap-1 text-sm font-bold text-slate-900">
            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" aria-hidden="true" />
            {Number(stats.ratingAvg) > 0 ? Number(stats.ratingAvg).toFixed(1) : 'New'}
          </p>
          <p className="mt-0.5 text-[11px] font-medium text-slate-500">Rating</p>
        </div>
        <div>
          <p className="text-sm font-bold text-slate-900">{Number(stats.itemsSold) || 0}</p>
          <p className="mt-0.5 text-[11px] font-medium text-slate-500">Sold</p>
        </div>
      </div>
    </Link>
  );
}
