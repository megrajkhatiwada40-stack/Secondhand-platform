import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { MessageCircle, Send } from 'lucide-react';
import Alert from '../ui/Alert';
import Button from '../ui/Button';
import Modal from '../ui/Modal';
import { useToast } from '../ui/ToastProvider';
import { getApiError } from '../../lib/errors';
import { marketplaceService } from '../../services/marketplaceService';
import { useAuthStore } from '../../store/authStore';

const MAX_MESSAGE_LENGTH = 4000;

export default function ContactSellerButton({
  sellerId,
  sellerName = 'the seller',
  productId,
  productTitle,
  variant = 'secondary',
  size = 'md',
  className = '',
  label = 'Message seller',
}) {
  const user = useAuthStore((state) => state.user);
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  if (!sellerId || (user && user.id === sellerId)) return null;

  const handleOpen = () => {
    if (!user) {
      navigate('/login', {
        state: {
          from: { pathname: location.pathname, search: location.search, hash: location.hash },
          notice: 'Sign in with a customer account to message a seller.',
        },
      });
      return;
    }
    if (user.role !== 'USER') {
      toast.info('Only customer accounts can start a conversation with a seller.');
      return;
    }
    setError(null);
    setMessage(
      productTitle ? `Hi, I'm interested in "${productTitle}". Is it still available?` : '',
    );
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
    const body = message.trim();
    if (!body) {
      setError({ message: 'Write a message before sending.' });
      return;
    }
    if (body.length > MAX_MESSAGE_LENGTH) {
      setError({ message: `Messages can be at most ${MAX_MESSAGE_LENGTH} characters.` });
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const result = await marketplaceService.startConversation({
        sellerId,
        ...(productId ? { productId } : {}),
      });
      const conversation = result?.conversation || result;
      if (!conversation?.id) {
        throw new Error('We could not start the conversation. Please try again.');
      }
      await marketplaceService.sendMessage(conversation.id, body);
      setOpen(false);
      setMessage('');
      toast.success(`Message sent to ${sellerName}.`);
    } catch (sendError) {
      setError(getApiError(sendError));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button type="button" variant={variant} size={size} className={className} onClick={handleOpen}>
        <MessageCircle className="h-4 w-4" aria-hidden="true" />
        {label}
      </Button>

      <Modal
        open={open}
        title={`Message ${sellerName}`}
        description={
          productTitle
            ? `Ask about "${productTitle}" or anything else from this seller.`
            : 'Start a conversation with this seller.'
        }
        onClose={handleClose}
      >
        <form onSubmit={handleSubmit} noValidate>
          {error ? (
            <Alert variant="error" className="mb-4">
              {error.message || 'Your message could not be sent.'}
            </Alert>
          ) : null}
          <label htmlFor="contact-seller-message" className="block text-sm font-semibold text-slate-800">
            Your message
          </label>
          <textarea
            id="contact-seller-message"
            rows={5}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            maxLength={MAX_MESSAGE_LENGTH}
            disabled={busy}
            className="mt-1.5 block w-full resize-y rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 disabled:bg-slate-50"
            placeholder="Hi, is this item still available?"
            aria-describedby="contact-seller-count"
          />
          <p id="contact-seller-count" className="mt-1.5 text-right text-[11px] text-slate-500">
            {message.length} / {MAX_MESSAGE_LENGTH}
          </p>
          <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={handleClose} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" loading={busy} loadingText="Sending…">
              <Send className="h-4 w-4" aria-hidden="true" />
              Send message
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
