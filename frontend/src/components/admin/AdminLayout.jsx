import { NavLink, Outlet } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  ClipboardList,
  FolderTree,
  LayoutDashboard,
  Package,
  Receipt,
  RotateCcw,
  Settings,
  ShieldAlert,
  Star,
  Store,
  Users,
} from 'lucide-react';
import { cx } from '../../lib/cx';
import { useNotificationStore } from '../../store/notificationStore';

const TABS = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/admin/users', label: 'Users', icon: Users },
  { to: '/admin/sellers', label: 'Sellers', icon: Store },
  { to: '/admin/products', label: 'Products', icon: Package },
  { to: '/admin/orders', label: 'Orders', icon: Receipt },
  { to: '/admin/refunds', label: 'Refunds', icon: RotateCcw },
  { to: '/admin/categories', label: 'Categories', icon: FolderTree },
  { to: '/admin/reviews', label: 'Reviews', icon: Star },
  { to: '/admin/reports', label: 'Reports', icon: ShieldAlert },
  { to: '/admin/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/admin/settings', label: 'Settings', icon: Settings },
  { to: '/admin/notifications', label: 'Notifications', icon: Bell },
  { to: '/admin/audit-logs', label: 'Audit logs', icon: ClipboardList },
];

export default function AdminLayout() {
  const unreadCount = useNotificationStore((state) => state.unreadCount);

  return (
    <div className="lg:grid lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-7">
      <nav
        aria-label="Admin workspace"
        className="-mx-1 flex gap-1 overflow-x-auto pb-1 lg:sticky lg:top-24 lg:mx-0 lg:flex-col lg:gap-0.5 lg:self-start lg:overflow-visible lg:rounded-2xl lg:border lg:border-slate-200 lg:bg-white lg:p-2.5 lg:shadow-card"
      >
        {TABS.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            end={tab.end}
            className={({ isActive }) =>
              cx(
                'inline-flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition-colors',
                isActive
                  ? 'bg-brand-700 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
              )
            }
          >
            <tab.icon className="h-4 w-4" aria-hidden="true" />
            {tab.label}
            {tab.to === '/admin/notifications' && unreadCount > 0 ? (
              <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-accent-500 px-1.5 text-[10px] font-bold leading-5 text-white">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            ) : null}
          </NavLink>
        ))}
      </nav>

      <div className="mt-6 min-w-0 lg:mt-0">
        <Outlet />
      </div>
    </div>
  );
}
