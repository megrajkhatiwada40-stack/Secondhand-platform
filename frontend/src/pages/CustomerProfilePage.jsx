import AccountSummaryCard from '../components/account/AccountSummaryCard';
import ChangePasswordForm from '../components/account/ChangePasswordForm';
import ProfileDetailsForm from '../components/account/ProfileDetailsForm';
import SessionsCard from '../components/account/SessionsCard';
import { useAuthStore } from '../store/authStore';

export default function CustomerProfilePage() {
  const user = useAuthStore((state) => state.user);

  if (!user) return null;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-700">Account</p>
        <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
          Profile and security
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600">
          Manage your personal details, password and active sessions.
        </p>
      </div>

      <AccountSummaryCard user={user} />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] lg:items-start">
        <ProfileDetailsForm user={user} />
        <div className="space-y-6">
          <ChangePasswordForm />
          <SessionsCard />
        </div>
      </div>
    </div>
  );
}
