import AccountSummaryCard from '../components/account/AccountSummaryCard';
import ChangePasswordForm from '../components/account/ChangePasswordForm';
import ProfileDetailsForm from '../components/account/ProfileDetailsForm';
import SessionsCard from '../components/account/SessionsCard';
import { useAuthStore } from '../store/authStore';

export default function AccountPage() {
  const user = useAuthStore((state) => state.user);

  if (!user) return null;

  return (
    <div className="space-y-6">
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
