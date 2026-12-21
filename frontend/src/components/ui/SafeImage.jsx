import { useEffect, useState } from 'react';
import { ImageOff } from 'lucide-react';
import { cx } from '../../lib/cx';

export default function SafeImage({ src, alt = '', className = '', fallbackClassName = '' }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <span
        className={cx(
          'flex h-full w-full items-center justify-center bg-gradient-to-br from-slate-100 to-brand-50 text-slate-400',
          fallbackClassName,
        )}
        aria-hidden="true"
      >
        <ImageOff className="h-8 w-8" />
      </span>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={cx('h-full w-full object-cover', className)}
    />
  );
}
