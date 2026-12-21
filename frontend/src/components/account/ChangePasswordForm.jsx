import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import Alert from '../ui/Alert';
import Button from '../ui/Button';
import FormField from '../ui/FormField';
import PasswordChecklist from '../ui/PasswordChecklist';
import PasswordInput from '../ui/PasswordInput';
import { applyServerFieldErrors, getApiError } from '../../lib/errors';
import { changePasswordSchema } from '../../lib/schemas/profileSchemas';
import { useAuthStore } from '../../store/authStore';

export default function ChangePasswordForm() {
  const changePassword = useAuthStore((state) => state.changePassword);
  const [formError, setFormError] = useState(null);

  const {
    register,
    handleSubmit,
    watch,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: {
      currentPassword: '',
      newPassword: '',
      confirmPassword: '',
    },
    mode: 'onTouched',
  });

  const newPassword = watch('newPassword');

  const onSubmit = async (values) => {
    setFormError(null);
    try {
      await changePassword({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      });
    } catch (error) {
      const apiError = getApiError(error);
      const mappedCount = applyServerFieldErrors(apiError.fieldErrors, setError, [
        'currentPassword',
        'newPassword',
        'confirmPassword',
      ]);

      let specificCount = mappedCount;
      if (apiError.code === 'INVALID_CURRENT_PASSWORD') {
        setError('currentPassword', { type: 'server', message: apiError.message });
        specificCount += 1;
      } else if (apiError.code === 'PASSWORD_REUSE') {
        setError('newPassword', { type: 'server', message: apiError.message });
        specificCount += 1;
      }

      if (specificCount === 0) {
        setFormError(apiError.message);
      }
    }
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card sm:p-7">
      <h2 className="text-lg font-bold text-slate-900">Change password</h2>
      <p className="mt-1 text-sm leading-relaxed text-slate-600">
        For your security, changing your password signs you out on every device.
      </p>

      {formError ? (
        <Alert variant="error" className="mt-5">
          {formError}
        </Alert>
      ) : null}

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-6 space-y-5">
        <FormField
          label="Current password"
          htmlFor="currentPassword"
          error={errors.currentPassword?.message}
          required
        >
          <PasswordInput
            id="currentPassword"
            autoComplete="current-password"
            placeholder="Enter your current password"
            invalid={Boolean(errors.currentPassword)}
            aria-describedby={errors.currentPassword ? 'currentPassword-error' : undefined}
            {...register('currentPassword')}
          />
        </FormField>

        <FormField label="New password" htmlFor="newPassword" error={errors.newPassword?.message} required>
          <PasswordInput
            id="newPassword"
            autoComplete="new-password"
            placeholder="Create a new password"
            invalid={Boolean(errors.newPassword)}
            aria-describedby={errors.newPassword ? 'newPassword-error' : undefined}
            {...register('newPassword')}
          />
          <PasswordChecklist password={newPassword} />
        </FormField>

        <FormField
          label="Confirm new password"
          htmlFor="confirmNewPassword"
          error={errors.confirmPassword?.message}
          required
        >
          <PasswordInput
            id="confirmNewPassword"
            autoComplete="new-password"
            placeholder="Re-enter your new password"
            invalid={Boolean(errors.confirmPassword)}
            aria-describedby={errors.confirmPassword ? 'confirmNewPassword-error' : undefined}
            {...register('confirmPassword')}
          />
        </FormField>

        <Button type="submit" className="w-full" loading={isSubmitting} loadingText="Updating password…">
          Update password
        </Button>
      </form>
    </section>
  );
}
