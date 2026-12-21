import { Link } from 'react-router-dom';
import { ArrowLeft, Compass } from 'lucide-react';
import Logo from '../components/ui/Logo';
import { getHomePath } from '../lib/roles';
import { useAuthStore } from '../store/authStore';

export default function NotFoundPage() {
  const user = useAuthStore((state) => state.user);
  const destination = user ? getHomePath(user.role) : '/login';

  return (
    <div className="flex min-h-screen flex-col bg-auth-pattern px-6 py-8">
      <div>
        <Logo to={destination} />
      </div>
      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-100">
          <Compass className="h-7 w-7" aria-hidden="true" />
        </span>
        <p className="mt-6 text-6xl font-extrabold tracking-tight text-brand-700">404</p>
        <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-slate-900">
          This aisle doesn&apos;t exist
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-600">
          The page you&apos;re looking for may have been moved or never existed. Let&apos;s get you back to
          familiar ground.
        </p>
        <Link
          to={destination}
          className="mt-7 inline-flex items-center justify-center gap-2 rounded-xl bg-brand-700 px-5 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-800"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {user ? 'Back to your workspace' : 'Back to sign in'}
        </Link>
      </main>
    </div>
  );
}
