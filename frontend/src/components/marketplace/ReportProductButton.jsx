import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Flag } from 'lucide-react';
import Alert from '../ui/Alert';
import Button from '../ui/Button';
import Modal from '../ui/Modal';
import { useToast } from '../ui/ToastProvider';
import { getApiError } from '../../lib/errors';
import { marketplaceService } from '../../services/marketplaceService';
import { useAuthStore } from '../../store/authStore';

const REPORT_REASONS = [
  'Prohibited or unsafe item',
  'Counterfeit or stolen item',
  'Misleading or inaccurate listing',
  'Offensive content',
  'Spam or duplicate listing',
  'Other',
];

const MAX_DESCRIPTION_LENGTH = 2000;

export default function ReportProductButton({ product, className = '' }) {
  const user = useAuthStore((state) => state.user);
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  if (!product?.id) return null;

  const handleOpen = () => {
    if (!user) {
      navigate('/login', {
        state: {
          from: { pathname: location.pathname, search: location.search, hash: location.hash },
          notice: 'Sign in to report a listing.',
        },
      });
      return;
    }
    if (user.id === product.sellerId) {
      toast.info('You cannot report your own listing.');
      return;
    }
    if (!['USER', 'SALESPERSON'].includes(user.role)) {
      toast.info('This account cannot submit listing reports.');
      return;
    }
    setError(null);
    setReason('');
    setDescription('');
    setOpen(true);
  };

  const handleClose = () => {
    if (busy) return;
    setOpen(false);
    setError(null);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (busy) return;
    if (!reason) {
      setError({ message: 'Choose a reason for your report.' });
      return;
    }
    if (description.trim().length > MAX_DESCRIPTION_LENGTH) {
      setError({ message: `Details can be at most ${MAX_DESCRIPTION_LENGTH} characters.` });
      return;
    }

    setBusy(true);
    setError(null);
    try {
      await marketplaceService.createReport({
        targetType: 'PRODUCT',
        targetId: product.id,
        reason,
        description: description.trim() || undefined,
      });
      setOpen(false);
      toast.success('Report submitted. Our moderation team will review this listing.');
    } catch (reportError) {
      setError(getApiError(reportError));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        className={`inline-flex items-center gap-1.5 rounded-lg text-xs font-semibold text-slate-500 transition-colors hover:text-red-600 ${className}`}
      >
        <Flag className="h-3.5 w-3.5" aria-hidden="true" />
        Report listing
      </button>

      <Modal
        open={open}
        title="Report this listing"
        description={`Tell us what is wrong with "${product.title}".`}
        onClose={handleClose}
      >
        <form onSubmit={handleSubmit} noValidate>
          {error ? (
            <Alert variant="error" className="mb-4">
              {error.message || 'Your report could not be submitted.'}
            </Alert>
          ) : null}

          <label htmlFor="report-reason" className="block text-sm font-semibold text-slate-800">
            Reason
          </label>
          <select
            id="report-reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            disabled={busy}
            className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 disabled:bg-slate-50"
          >
            <option value="">Select a reason</option>
            {REPORT_REASONS.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>

          <label
            htmlFor="report-description"
            className="mt-4 block text-sm font-semibold text-slate-800"
          >
            Details <span className="font-normal text-slate-500">(optional)</span>
          </label>
          <textarea
            id="report-description"
            rows={4}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            maxLength={MAX_DESCRIPTION_LENGTH}
            disabled={busy}
            className="mt-1.5 block w-full resize-y rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 disabled:bg-slate-50"
            placeholder="Add anything that helps our team review this listing."
          />

          <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={handleClose} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" loading={busy} loadingText="Submitting…">
              Submit report
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
