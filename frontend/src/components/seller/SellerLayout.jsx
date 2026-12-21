import { NavLink, Outlet } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  LayoutDashboard,
  MessageCircle,
  Package,
  Receipt,
  UserRound,
} from 'lucide-react';
import { cx } from '../../lib/cx';
import { useNotificationStore } from '../../store/notificationStore';

const TABS = [
  { to: '/seller', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/seller/products', label: 'Products', icon: Package },
  { to: '/seller/orders', label: 'Orders', icon: Receipt },
  { to: '/seller/earnings', label: 'Earnings', icon: BarChart3 },
  { to: '/seller/messages', label: 'Messages', icon: MessageCircle },
  { to: '/seller/notifications', label: 'Notifications', icon: Bell },
  { to: '/seller/profile', label: 'Profile', icon: UserRound },
];

export default function SellerLayout() {
  const unreadCount = useNotificationStore((state) => state.unreadCount);

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-9">
      <nav aria-label="Seller workspace" className="-mx-1 flex gap-1 overflow-x-auto pb-1">
        {TABS.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            end={tab.end}
            className={({ isActive }) =>
              cx(
                'inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold transition-colors',
                isActive
                  ? 'bg-brand-700 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
              )
            }
          >
            <tab.icon className="h-4 w-4" aria-hidden="true" />
            {tab.label}
            {tab.to === '/seller/notifications' && unreadCount > 0 ? (
              <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-accent-500 px-1.5 text-[10px] font-bold leading-5 text-white">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            ) : null}
          </NavLink>
        ))}
      </nav>

      <div className="mt-6">
        <Outlet />
      </div>
    </div>
  );
}
