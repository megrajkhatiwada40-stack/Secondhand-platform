import { useState } from 'react';
import { LogOut } from 'lucide-react';
import Alert from '../ui/Alert';
import Button from '../ui/Button';
import ConfirmDialog from '../ui/ConfirmDialog';
import { getApiError } from '../../lib/errors';
import { useAuthStore } from '../../store/authStore';

export default function SessionsCard() {
  const logoutAll = useAuthStore((state) => state.logoutAll);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleConfirm = async () => {
    setError(null);
    setLoading(true);
    try {
      await logoutAll();
    } catch (requestError) {
      setError(getApiError(requestError).message);
      setLoading(false);
      setConfirmOpen(false);
    }
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card sm:p-7">
      <h2 className="text-lg font-bold text-slate-900">Sessions</h2>
      <p className="mt-1 text-sm leading-relaxed text-slate-600">
        Signed in on another device or using a shared computer? You can end every session at once.
      </p>

      {error ? (
        <Alert variant="error" className="mt-5">
          {error}
        </Alert>
      ) : null}

      <Button
        variant="outlineDanger"
        className="mt-5 w-full"
        onClick={() => setConfirmOpen(true)}
        disabled={loading}
      >
        <LogOut className="h-4 w-4" aria-hidden="true" />
        Sign out of all devices
      </Button>

      <ConfirmDialog
        open={confirmOpen}
        title="Sign out of all devices?"
        description="This will end every active session, including this one. You will need to sign in again to access your account."
        confirmLabel="Sign out everywhere"
        cancelLabel="Stay signed in"
        loading={loading}
        onConfirm={handleConfirm}
        onClose={() => {
          if (!loading) setConfirmOpen(false);
        }}
      />
    </section>
  );
}
