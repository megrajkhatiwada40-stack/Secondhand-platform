import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import Alert from '../ui/Alert';
import Avatar from '../ui/Avatar';
import Button from '../ui/Button';
import FormField from '../ui/FormField';
import Input from '../ui/Input';
import { applyServerFieldErrors, getApiError } from '../../lib/errors';
import { updateProfileSchema } from '../../lib/schemas/profileSchemas';
import { isValidHttpUrl } from '../../lib/schemas/authSchemas';
import { useAuthStore } from '../../store/authStore';

export default function ProfileDetailsForm({ user }) {
  const updateProfile = useAuthStore((state) => state.updateProfile);
  const [formError, setFormError] = useState(null);
  const [success, setSuccess] = useState(null);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setError,
    formState: { errors, isSubmitting, isDirty },
  } = useForm({
    resolver: zodResolver(updateProfileSchema),
    defaultValues: {
      fullName: user.fullName || '',
      phone: user.phone || '',
      avatarUrl: user.avatarUrl || '',
    },
    mode: 'onTouched',
  });

  useEffect(() => {
    reset({
      fullName: user.fullName || '',
      phone: user.phone || '',
      avatarUrl: user.avatarUrl || '',
    });
  }, [user.id, user.fullName, user.phone, user.avatarUrl, reset]);

  const previewName = watch('fullName');
  const previewAvatar = watch('avatarUrl');
  const hasAvatarPreview = isValidHttpUrl((previewAvatar || '').trim());

  const onSubmit = async (values) => {
    setFormError(null);
    setSuccess(null);

    if (user.phone && !values.phone.trim()) {
      setError('phone', {
        type: 'manual',
        message: 'Phone number cannot be removed here. Enter a new number to change it.',
      });
      return;
    }

    const payload = {
      fullName: values.fullName.trim(),
      avatarUrl: values.avatarUrl.trim() ? values.avatarUrl.trim() : null,
    };
    if (values.phone.trim()) payload.phone = values.phone.trim();

    try {
      const updated = await updateProfile(payload);
      reset({
        fullName: updated.fullName || '',
        phone: updated.phone || '',
        avatarUrl: updated.avatarUrl || '',
      });
      setSuccess('Your profile details have been updated.');
    } catch (error) {
      const apiError = getApiError(error);
      const mappedCount = applyServerFieldErrors(apiError.fieldErrors, setError, [
        'fullName',
        'phone',
        'avatarUrl',
      ]);
      if (apiError.code === 'VALIDATION_ERROR' && mappedCount > 0) return;
      setFormError(apiError.message);
    }
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card sm:p-7">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Profile details</h2>
          <p className="mt-1 text-sm leading-relaxed text-slate-600">
            Update your name, phone number, and profile photo. Changes apply immediately.
          </p>
        </div>
        <Avatar
          size="lg"
          name={previewName || user.fullName}
          src={hasAvatarPreview ? previewAvatar.trim() : null}
          className="hidden shrink-0 sm:inline-flex"
        />
      </div>

      {formError ? (
        <Alert variant="error" className="mt-5">
          {formError}
        </Alert>
      ) : null}
      {success ? (
        <Alert variant="success" className="mt-5">
          {success}
        </Alert>
      ) : null}

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-6 space-y-5">
        <FormField label="Full name" htmlFor="profileFullName" error={errors.fullName?.message} required>
          <Input
            id="profileFullName"
            type="text"
            autoComplete="name"
            placeholder="Your full name"
            invalid={Boolean(errors.fullName)}
            aria-describedby={errors.fullName ? 'profileFullName-error' : undefined}
            {...register('fullName')}
          />
        </FormField>

        <div className="grid gap-5 sm:grid-cols-2">
          <FormField
            label="Phone number"
            htmlFor="profilePhone"
            error={errors.phone?.message}
            optional={!user.phone}
            hint={user.phone ? 'Cannot be removed here' : 'For order updates'}
          >
            <Input
              id="profilePhone"
              type="tel"
              autoComplete="tel"
              placeholder="+977 98XXXXXXXX"
              invalid={Boolean(errors.phone)}
              aria-describedby={errors.phone ? 'profilePhone-error' : undefined}
              {...register('phone')}
            />
          </FormField>

          <FormField
            label="Avatar image URL"
            htmlFor="profileAvatarUrl"
            error={errors.avatarUrl?.message}
            optional
          >
            <Input
              id="profileAvatarUrl"
              type="url"
              inputMode="url"
              autoComplete="url"
              placeholder="https://example.com/photo.jpg"
              invalid={Boolean(errors.avatarUrl)}
              aria-describedby={errors.avatarUrl ? 'profileAvatarUrl-error' : undefined}
              {...register('avatarUrl')}
            />
          </FormField>
        </div>

        <div className="flex flex-col gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-slate-500">
            Clear the avatar URL and save to remove your profile photo.
          </p>
          <Button
            type="submit"
            loading={isSubmitting}
            loadingText="Saving…"
            disabled={!isDirty}
            className="w-full sm:w-auto"
          >
            Save changes
          </Button>
        </div>
      </form>
    </section>
  );
}
