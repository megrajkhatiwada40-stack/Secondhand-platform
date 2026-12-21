import { Star } from 'lucide-react';
import { cx } from '../../lib/cx';
import { formatRating } from '../../lib/marketplace';

export default function RatingStars({ rating = 0, count, showCount = false, className = '' }) {
  const value = Number(rating) || 0;
  const rounded = Math.round(value);

  return (
    <div className={cx('flex items-center gap-1.5', className)}>
      <span className="inline-flex items-center gap-0.5" aria-hidden="true">
        {[1, 2, 3, 4, 5].map((star) => (
          <Star
            key={star}
            className={cx(
              'h-3.5 w-3.5',
              star <= rounded ? 'fill-amber-400 text-amber-400' : 'text-slate-300',
            )}
          />
        ))}
      </span>
      <span className="text-xs font-medium text-slate-500">
        {value > 0 ? value.toFixed(1) : 'New'}
        {showCount && Number(count) > 0 ? ` (${count})` : ''}
      </span>
      <span className="sr-only">
        {value > 0 ? `Rated ${formatRating(value)}` : 'No ratings yet'}
        {showCount && Number(count) > 0 ? ` from ${count} reviews` : ''}
      </span>
    </div>
  );
}
