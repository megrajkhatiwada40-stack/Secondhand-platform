import Avatar from '../ui/Avatar';
import { RoleBadge, StatusBadge } from '../ui/Badge';
import { formatDate, formatDateTime } from '../../lib/format';
import { ROLE_LABELS } from '../../lib/roles';

export default function AccountSummaryCard({ user }) {
  return (
    <section className="relative overflow-hidden rounded-2xl bg-brand-950 p-6 text-white shadow-lift sm:p-8">
      <div
        className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full bg-brand-500/25 blur-3xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -bottom-28 left-1/3 h-64 w-64 rounded-full bg-accent-500/15 blur-3xl"
        aria-hidden="true"
      />

      <div className="relative flex flex-col gap-7 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <Avatar
            size="xl"
            name={user.fullName}
            src={user.avatarUrl}
            className="ring-4 ring-white/15"
          />
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-300">
              {ROLE_LABELS[user.role] || 'Member'} account
            </p>
            <h1 className="mt-1 break-words text-2xl font-extrabold tracking-tight sm:text-3xl">
              {user.fullName}
            </h1>
            <p className="mt-1 break-all text-sm text-brand-100/75">{user.email}</p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <RoleBadge role={user.role} />
              <StatusBadge status={user.status} />
            </div>
          </div>
        </div>

        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 text-sm sm:grid-cols-3 lg:max-w-xl">
          <div>
            <dt className="text-[11px] font-semibold uppercase tracking-wider text-brand-300/80">Member since</dt>
            <dd className="mt-1 font-semibold text-white">{formatDate(user.createdAt)}</dd>
          </div>
          <div>
            <dt className="text-[11px] font-semibold uppercase tracking-wider text-brand-300/80">Last sign in</dt>
            <dd className="mt-1 font-semibold text-white">{formatDateTime(user.lastLoginAt)}</dd>
          </div>
          <div className="col-span-2 sm:col-span-1">
            <dt className="text-[11px] font-semibold uppercase tracking-wider text-brand-300/80">Phone</dt>
            <dd className="mt-1 break-words font-semibold text-white">{user.phone || 'Not added'}</dd>
          </div>
        </dl>
      </div>
    </section>
  );
}
