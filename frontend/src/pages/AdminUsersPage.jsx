import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, RefreshCw, Search, Users, X } from 'lucide-react';
import Button from '../components/ui/Button';
import EmptyState from '../components/ui/EmptyState';
import Pagination from '../components/ui/Pagination';
import { RoleBadge } from '../components/ui/Badge';
import { AdminErrorState, AdminListSkeleton, AdminPageHeader, AdminStatusBadge } from '../components/admin/AdminUI';
import { getApiError } from '../lib/errors';
import { formatDate, formatDateTime } from '../lib/format';
import { USER_STATUSES } from '../lib/admin';
import { ROLE_LABELS } from '../lib/roles';
import { adminService } from '../services/adminService';

const PAGE_LIMIT = 10;

export default function AdminUsersPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const roleFilter = searchParams.get('role') || '';
  const statusFilter = searchParams.get('status') || '';
  const searchQuery = searchParams.get('search') || '';
  const page = Math.max(1, Number(searchParams.get('page')) || 1);

  const [searchInput, setSearchInput] = useState(searchQuery);
  const [users, setUsers] = useState([]);
  const [meta, setMeta] = useState(null);
  const [status, setStatus] = useState('loading');
  const [loadError, setLoadError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    setSearchInput(searchQuery);
  }, [searchQuery]);

  const updateParams = useCallback(
    (patch) => {
      setSearchParams(
        (previous) => {
          const next = new URLSearchParams(previous);
          Object.entries(patch).forEach(([key, value]) => {
            if (value === '' || value == null || (key === 'page' && Number(value) <= 1)) {
              next.delete(key);
            } else {
              next.set(key, String(value));
            }
          });
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const load = useCallback(
    async ({ silent = false } = {}) => {
      if (silent) setRefreshing(true);
      else {
        setStatus('loading');
        setLoadError(null);
      }
      try {
        const result = await adminService.getUsers({
          role: roleFilter,
          status: statusFilter,
          search: searchQuery,
          page,
          limit: PAGE_LIMIT,
        });
        setUsers(result.items);
        setMeta(result.meta);
        setStatus('ready');
      } catch (error) {
        if (!silent) {
          setLoadError(getApiError(error));
          setStatus('error');
        }
      } finally {
        setRefreshing(false);
      }
    },
    [roleFilter, statusFilter, searchQuery, page],
  );

  useEffect(() => {
    load();
  }, [load]);

  const hasFilters = Boolean(roleFilter || statusFilter || searchQuery);

  const handleSearchSubmit = (event) => {
    event.preventDefault();
    updateParams({ search: searchInput.trim(), page: 1 });
  };

  const clearFilters = () => {
    setSearchInput('');
    setSearchParams(new URLSearchParams(), { replace: true });
  };

  return (
    <div className="space-y-5">
      <AdminPageHeader
        eyebrow="People"
        title="Users"
        description="Search customers, sellers and administrators. Suspend or reactivate non-admin accounts from a user's detail page."
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => load({ silent: true })}
            loading={refreshing}
            loadingText="Refreshing…"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </Button>
        }
      />

      <section
        aria-label="User filters"
        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card sm:p-5"
      >
        <form
          onSubmit={handleSearchSubmit}
          className="grid gap-3 md:grid-cols-[minmax(0,1fr)_170px_170px_auto] md:items-end"
        >
          <div>
            <label htmlFor="admin-user-search" className="mb-1.5 block text-xs font-semibold text-slate-600">
              Search users
            </label>
            <input
              id="admin-user-search"
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Name, email or phone"
              maxLength={120}
              className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            />
          </div>
          <div>
            <label htmlFor="admin-user-role" className="mb-1.5 block text-xs font-semibold text-slate-600">
              Role
            </label>
            <select
              id="admin-user-role"
              value={roleFilter}
              onChange={(event) => updateParams({ role: event.target.value, page: 1 })}
              className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            >
              <option value="">All roles</option>
              {Object.entries(ROLE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="admin-user-status" className="mb-1.5 block text-xs font-semibold text-slate-600">
              Account status
            </label>
            <select
              id="admin-user-status"
              value={statusFilter}
              onChange={(event) => updateParams({ status: event.target.value, page: 1 })}
              className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            >
              <option value="">All statuses</option>
              {USER_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {value === 'ACTIVE' ? 'Active' : 'Suspended'}
                </option>
              ))}
            </select>
          </div>
          <div className="flex gap-2 md:justify-end">
            <Button type="submit" variant="secondary">
              <Search className="h-4 w-4" aria-hidden="true" />
              Search
            </Button>
            {hasFilters ? (
              <Button type="button" variant="ghost" onClick={clearFilters}>
                <X className="h-4 w-4" aria-hidden="true" />
                Clear
              </Button>
            ) : null}
          </div>
        </form>
      </section>

      {status === 'loading' ? <AdminListSkeleton label="Loading users…" /> : null}

      {status === 'error' ? (
        <AdminErrorState
          title="We couldn't load users"
          error={loadError}
          onRetry={() => load()}
        />
      ) : null}

      {status === 'ready' && users.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No users found"
          description={
            hasFilters
              ? 'Try a different search or clear the filters.'
              : 'Registered users will appear here.'
          }
          action={
            hasFilters ? (
              <Button variant="secondary" onClick={clearFilters}>
                Clear filters
              </Button>
            ) : null
          }
        />
      ) : null}

      {status === 'ready' && users.length > 0 ? (
        <>
          <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card">
            {users.map((user) => (
              <li key={user.id} className="p-4 sm:p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-extrabold text-slate-900">{user.fullName}</p>
                      <RoleBadge role={user.role} />
                      <AdminStatusBadge status={user.status} />
                    </div>
                    <p className="mt-1 break-all text-xs text-slate-600">{user.email}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      {user.phone || 'No phone'} · Joined {formatDate(user.createdAt)}
                      {user.lastLoginAt ? ` · Last sign in ${formatDateTime(user.lastLoginAt)}` : ''}
                    </p>
                    {user.salespersonProfile ? (
                      <p className="mt-1 text-xs font-medium text-slate-600">
                        Store: {user.salespersonProfile.businessName} ·{' '}
                        {user.salespersonProfile.city || '—'}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {user.salespersonProfile ? (
                      <Link
                        to={`/admin/sellers/${user.salespersonProfile.id}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
                      >
                        Seller profile
                      </Link>
                    ) : null}
                    <Link
                      to={`/admin/users/${user.id}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-brand-200 bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-800 transition-colors hover:bg-brand-100"
                    >
                      View user
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <Pagination
            meta={meta}
            onPageChange={(nextPage) => updateParams({ page: nextPage })}
            itemLabel="users"
            ariaLabel="User pagination"
          />
        </>
      ) : null}
    </div>
  );
}
