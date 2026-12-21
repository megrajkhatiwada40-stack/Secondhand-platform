import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import SafeImage from '../ui/SafeImage';
import { cx } from '../../lib/cx';

const EMPTY_IMAGES = Object.freeze([]);

export default function ProductGallery({ images = EMPTY_IMAGES, title = 'Product' }) {
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    setActiveIndex(0);
  }, [images]);

  const safeImages = Array.isArray(images) ? images : [];
  const safeIndex = safeImages.length > 0 ? Math.min(activeIndex, safeImages.length - 1) : 0;
  const active = safeImages[safeIndex];
  const imageCount = safeImages.length;

  const go = (direction) => {
    if (imageCount < 2) return;
    setActiveIndex((current) => (current + direction + imageCount) % imageCount);
  };

  return (
    <div className="space-y-3">
      <div
        className="group relative aspect-[4/3] overflow-hidden rounded-2xl border border-slate-200 bg-slate-100"
        tabIndex={imageCount > 1 ? 0 : undefined}
        onKeyDown={(event) => {
          if (event.key === 'ArrowLeft') {
            event.preventDefault();
            go(-1);
          }
          if (event.key === 'ArrowRight') {
            event.preventDefault();
            go(1);
          }
        }}
        aria-label={imageCount > 1 ? `${title} image gallery. Use left and right arrow keys to browse.` : undefined}
      >
        <SafeImage
          src={active?.url}
          alt={active?.alt || `${title}${imageCount > 1 ? ` - image ${safeIndex + 1}` : ''}`}
          fallbackClassName="bg-gradient-to-br from-slate-100 to-brand-50"
        />

        {imageCount > 1 ? (
          <>
            <button
              type="button"
              onClick={() => go(-1)}
              className="absolute left-3 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-slate-700 shadow-card backdrop-blur transition-colors hover:bg-white"
              aria-label="Previous image"
            >
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => go(1)}
              className="absolute right-3 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-slate-700 shadow-card backdrop-blur transition-colors hover:bg-white"
              aria-label="Next image"
            >
              <ChevronRight className="h-5 w-5" aria-hidden="true" />
            </button>
            <span className="absolute bottom-3 right-3 rounded-full bg-slate-950/70 px-2.5 py-1 text-xs font-semibold text-white">
              {safeIndex + 1} / {imageCount}
            </span>
          </>
        ) : null}
      </div>

      {imageCount > 1 ? (
        <div className="flex gap-2 overflow-x-auto pb-1" aria-label="Product image thumbnails">
          {safeImages.map((image, index) => (
            <button
              key={image.id || image.url || index}
              type="button"
              onClick={() => setActiveIndex(index)}
              className={cx(
                'relative h-16 w-20 shrink-0 overflow-hidden rounded-xl border-2 bg-slate-100 transition-all sm:h-20 sm:w-24',
                index === safeIndex
                  ? 'border-brand-600 ring-2 ring-brand-500/20'
                  : 'border-transparent opacity-70 hover:opacity-100',
              )}
              aria-label={`Show image ${index + 1} of ${imageCount}`}
              aria-current={index === safeIndex ? 'true' : undefined}
            >
              <SafeImage src={image.url} alt="" />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
