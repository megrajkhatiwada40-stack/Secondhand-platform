import { HeartHandshake, RefreshCw, ShieldCheck } from 'lucide-react';
import Logo from '../ui/Logo';
import { cx } from '../../lib/cx';

const FEATURES = [
  {
    icon: ShieldCheck,
    title: 'Verified sellers',
    description: 'Every seller is reviewed before their store goes live.',
  },
  {
    icon: RefreshCw,
    title: 'Secondhand, first choice',
    description: 'Quality pre-loved goods at fair local prices.',
  },
  {
    icon: HeartHandshake,
    title: 'Built for Nepal',
    description: 'Buy and sell with confidence in your own community.',
  },
];

export default function AuthLayout({ children, maxWidth = 'max-w-md' }) {
  const year = new Date().getFullYear();

  return (
    <div className="min-h-screen bg-white lg:grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
      <aside className="relative hidden overflow-hidden bg-brand-950 px-12 py-12 text-white lg:flex lg:flex-col lg:justify-between xl:px-16">
        <div
          className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-brand-500/20 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-32 -left-20 h-[28rem] w-[28rem] rounded-full bg-accent-500/15 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.06]"
          aria-hidden="true"
          style={{
            backgroundImage:
              'radial-gradient(circle at 1px 1px, white 1px, transparent 0)',
            backgroundSize: '28px 28px',
          }}
        />

        <div className="relative">
          <Logo to="/" variant="light" />
        </div>

        <div className="relative max-w-lg py-10">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-semibold text-brand-100 backdrop-blur">
            <span className="h-1.5 w-1.5 rounded-full bg-accent-400" aria-hidden="true" />
            A smarter way to shop pre-loved
          </span>
          <h1 className="mt-6 text-balance text-4xl font-extrabold leading-[1.12] tracking-tight xl:text-5xl">
            Give great things a <span className="text-brand-300">second home.</span>
          </h1>
          <p className="mt-5 max-w-md text-base leading-relaxed text-brand-100/80">
            Discover trusted secondhand finds from local sellers, or turn the things you no longer need into
            something someone else will love.
          </p>

          <ul className="mt-10 space-y-5">
            {FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <li key={feature.title} className="flex items-start gap-3.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-brand-200 ring-1 ring-inset ring-white/10">
                    <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                  </span>
                  <span>
                    <span className="block text-sm font-bold text-white">{feature.title}</span>
                    <span className="mt-0.5 block text-sm leading-relaxed text-brand-100/70">
                      {feature.description}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>

        <p className="relative text-xs text-brand-200/60">
          © {year} Hamro Naya Bazar. Buy local. Sell simply.
        </p>
      </aside>

      <main className="flex min-h-screen flex-col bg-auth-pattern px-5 py-7 sm:px-10 lg:px-12">
        <div className="mb-8 lg:hidden">
          <Logo to="/" />
        </div>
        <div className={cx('mx-auto flex w-full flex-1 flex-col justify-center', maxWidth)}>
          <div className="animate-fade-up">{children}</div>
        </div>
        <p className="mt-8 text-center text-xs text-slate-400 lg:hidden">
          © {year} Hamro Naya Bazar
        </p>
      </main>
    </div>
  );
}
