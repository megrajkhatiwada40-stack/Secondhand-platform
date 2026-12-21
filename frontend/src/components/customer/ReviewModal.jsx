import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Star } from 'lucide-react';
import Alert from '../ui/Alert';
import Button from '../ui/Button';
import Modal from '../ui/Modal';
import { cx } from '../../lib/cx';
import { getApiError } from '../../lib/errors';
import { reviewSchema } from '../../lib/schemas/customerSchemas';
import { customerService } from '../../services/customerService';

export default function ReviewModal({ open, item, orderNumber, onClose, onSubmitted, onConflict }) {
  const [formError, setFormError] = useState(null);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(reviewSchema),
    defaultValues: { rating: 0, comment: '' },
    mode: 'onTouched',
  });

  useEffect(() => {
    if (!open) return;
    reset({ rating: 0, comment: '' });
    setFormError(null);
  }, [open, item?.id, reset]);

  const rating = Number(watch('rating')) || 0;
  const comment = watch('comment') || '';

  const handleClose = () => {
    if (isSubmitting) return;
    onClose?.();
  };

  const onSubmit = async (values) => {
    if (isSubmitting || !item?.id) return;
    setFormError(null);
    try {
      const review = await customerService.createReview({
        orderItemId: item.id,
        rating: Number(values.rating),
        comment: values.comment.trim() || undefined,
      });
      onSubmitted?.(review);
    } catch (error) {
      const apiError = getApiError(error);
      if (
        ['ALREADY_REVIEWED', 'REVIEW_NOT_ELIGIBLE', 'SELF_REVIEW_FORBIDDEN'].includes(apiError.code)
      ) {
        onConflict?.(apiError);
        return;
      }
      setFormError(apiError.message || 'Your review could not be submitted. Please try again.');
    }
  };

  return (
    <Modal
      open={open}
      title="Write a review"
      description={
        item
          ? `Review "${item.titleSnapshot}" from order ${orderNumber || ''}.`
          : 'Share your experience with this purchase.'
      }
      onClose={handleClose}
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        {formError ? (
          <Alert variant="error" className="mb-4">
            {formError}
          </Alert>
        ) : null}

        <fieldset>
          <legend className="text-sm font-semibold text-slate-800">
            Your rating <span className="text-red-500">*</span>
          </legend>
          <div className="mt-2 flex items-center gap-1.5" role="group" aria-label="Star rating">
            {[1, 2, 3, 4, 5].map((value) => (
              <button
                key={value}
                type="button"
                disabled={isSubmitting}
                aria-label={`Rate ${value} star${value === 1 ? '' : 's'}`}
                aria-pressed={rating >= value}
                onClick={() => {
                  setValue('rating', value, { shouldValidate: true, shouldDirty: true });
                  clearErrors('rating');
                }}
                className={cx(
                  'rounded-lg p-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500',
                  rating >= value ? 'text-amber-400' : 'text-slate-300 hover:text-amber-300',
                )}
              >
                <Star
                  className={cx('h-8 w-8', rating >= value ? 'fill-current' : '')}
                  aria-hidden="true"
                />
              </button>
            ))}
            <span className="ml-2 text-sm font-semibold text-slate-600" aria-live="polite">
              {rating > 0 ? `${rating} / 5` : 'Select a rating'}
            </span>
          </div>
          {errors.rating?.message ? (
            <p role="alert" className="mt-1.5 text-xs font-medium text-red-600">
              {errors.rating.message}
            </p>
          ) : null}
        </fieldset>

        <label htmlFor="review-comment" className="mt-5 block text-sm font-semibold text-slate-800">
          Your review <span className="ml-1 text-xs font-normal text-slate-400">Optional</span>
        </label>
        <textarea
          id="review-comment"
          rows={4}
          maxLength={2000}
          disabled={isSubmitting}
          placeholder="Tell other buyers how the item was, how it was packed, or how the seller handled the handover."
          className="mt-1.5 block w-full resize-y rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 disabled:bg-slate-50"
          aria-describedby="review-comment-count"
          aria-invalid={Boolean(errors.comment) || undefined}
          {...register('comment')}
        />
        <div className="mt-1.5 flex items-center justify-between gap-3 text-[11px] text-slate-500">
          <span>
            {errors.comment?.message ? (
              <span className="font-medium text-red-600">{errors.comment.message}</span>
            ) : (
              'Reviews are published after moderation.'
            )}
          </span>
          <span id="review-comment-count">{comment.length} / 2000</span>
        </div>

        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={handleClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" loading={isSubmitting} loadingText="Submitting…">
            Submit review
          </Button>
        </div>
      </form>
    </Modal>
  );
}
