import { useCallback, useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  AlertCircle,
  BadgeCheck,
  Ban,
  Clock,
  FileText,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import Alert from '../components/ui/Alert';
import Button from '../components/ui/Button';
import FormField from '../components/ui/FormField';
import Input, { inputClasses } from '../components/ui/Input';
import { StatusBadge } from '../components/ui/Badge';
import UrlListField from '../components/ui/UrlListField';
import { SALESPERSON_STATUS_CONTENT } from '../lib/constants';
import { applyServerFieldErrors, getApiError } from '../lib/errors';
import { getFieldErrorMessage } from '../lib/forms';
import { sellerProfileSchema } from '../lib/schemas/sellerSchemas';
import { sellerService } from '../services/sellerService';
import { useAuthStore } from '../store/authStore';

const EMPTY_FORM = {
  businessName: '',
  businessAddress: '',
  city: '',
  phone: '',
  description: '',
  verificationDocuments: [''],
};

const STATUS_BANNER_STYLES = {
  PENDING: {
    container: 'border-amber-200 bg-amber-50',
    iconWrap: 'bg-amber-100 text-amber-700',
    icon: Clock,
  },
  APPROVED: {
    container: 'border-emerald-200 bg-emerald-50',
    iconWrap: 'bg-emerald-100 text-emerald-700',
    icon: ShieldCheck,
  },
  REJECTED: {
    container: 'border-red-200 bg-red-50',
    iconWrap: 'bg-red-100 text-red-700',
    icon: AlertCircle,
  },
  SUSPENDED: {
    container: 'border-red-200 bg-red-50',
    iconWrap: 'bg-red-100 text-red-700',
    icon: Ban,
  },
  DRAFT: {
    container: 'border-slate-200 bg-slate-50',
    iconWrap: 'bg-slate-200 text-slate-700',
    icon: FileText,
  },
};

function StatusBanner({ profile }) {
  const content =
    SALESPERSON_STATUS_CONTENT[profile.status] || {
      label: profile.status || 'Unknown',
      tone: 'neutral',
      title: 'Seller application',
      description: 'Keep your store details accurate while your application is processed.',
    };
  const style = STATUS_BANNER_STYLES[profile.status] || STATUS_BANNER_STYLES.DRAFT;
  const Icon = style.icon;
  const reason =
    profile.status === 'REJECTED'
      ? profile.rejectionReason
      : profile.status === 'SUSPENDED'
        ? profile.suspensionReason
        : null;

  return (
    <section className={`rounded-2xl border p-5 sm:p-6 ${style.container}`}>
      <div className="flex items-start gap-4">
        <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${style.iconWrap}`}>
          <Icon className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={profile.status} label={content.label} />
          </div>
          <h2 className="mt-2 text-lg font-bold text-slate-900">{content.title}</h2>
          <p className="mt-1 text-sm leading-relaxed text-slate-700">{content.description}</p>
          {reason ? (
            <div className="mt-4 rounded-xl bg-white/80 px-4 py-3 text-sm text-slate-700 ring-1 ring-inset ring-black/5">
              <span className="font-semibold text-slate-900">
                {profile.status === 'REJECTED' ? 'Admin feedback:' : 'Reason:'}
              </span>{' '}
              {reason}
            </div>
          ) : null}
          {profile.status === 'APPROVED' && profile.approvedAt ? (
            <p className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
              <BadgeCheck className="h-4 w-4" aria-hidden="true" />
              Approved on {new Date(profile.approvedAt).toLocaleDateString('en-US', { dateStyle: 'medium' })}
            </p>
          ) : null}
        </div>
      </div>
    </section>
  );
}

function ProfileSkeleton() {
  return (
    <div role="status" aria-live="polite" className="space-y-6">
      <span className="sr-only">Loading your seller profile…</span>
      <div className="h-36 animate-pulse rounded-2xl bg-slate-200/70" />
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card sm:p-7">
        <div className="h-5 w-40 animate-pulse rounded bg-slate-200" />
        <div className="mt-3 h-4 w-72 max-w-full animate-pulse rounded bg-slate-100" />
        <div className="mt-7 grid gap-5 sm:grid-cols-2">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className={index < 2 ? 'sm:col-span-2' : ''}>
              <div className="h-4 w-28 animate-pulse rounded bg-slate-200" />
              <div className="mt-2 h-10 animate-pulse rounded-xl bg-slate-100" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function toPayload(values) {
  return {
    businessName: values.businessName.trim(),
    businessAddress: values.businessAddress.trim(),
    city: values.city.trim(),
    phone: values.phone.trim(),
    description: values.description.trim() || null,
    verificationDocuments: values.verificationDocuments,
  };
}

export default function SellerProfilePage() {
  const mergeUser = useAuthStore((state) => state.mergeUser);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [submittingReview, setSubmittingReview] = useState(false);

  const fetchProfile = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await sellerService.getProfile();
      setProfile(data);
    } catch (error) {
      setLoadError(getApiError(error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting, isDirty },
  } = useForm({
    resolver: zodResolver(sellerProfileSchema),
    defaultValues: EMPTY_FORM,
    mode: 'onTouched',
  });

  useEffect(() => {
    if (!profile) return;
    reset({
      businessName: profile.businessName || '',
      businessAddress: profile.businessAddress || '',
      city: profile.city || '',
      phone: profile.phone || '',
      description: profile.description || '',
      verificationDocuments:
        profile.verificationDocuments?.length > 0 ? profile.verificationDocuments : [''],
    });
  }, [profile, reset]);

  const documentsError = getFieldErrorMessage(errors.verificationDocuments);
  const busy = isSubmitting || submittingReview;
  const canSubmitForReview = profile && ['DRAFT', 'REJECTED'].includes(profile.status);

  const handleApiFailure = (error) => {
    const apiError = getApiError(error);
    const mappedCount = applyServerFieldErrors(apiError.fieldErrors, setError, [
      'businessName',
      'businessAddress',
      'city',
      'phone',
      'description',
      'verificationDocuments',
    ]);
    if (!(apiError.code === 'VALIDATION_ERROR' && mappedCount > 0)) {
      setActionError(apiError.message);
    }
  };

  const onSubmit = async (values) => {
    setActionError(null);
    setNotice(null);
    try {
      const updated = await sellerService.updateProfile(toPayload(values));
      setProfile(updated);
      mergeUser({ salespersonProfile: updated });
      setNotice('Your store details have been saved.');
    } catch (error) {
      handleApiFailure(error);
    }
  };

  const handleResubmit = handleSubmit(async (values) => {
    setActionError(null);
    setNotice(null);
    setSubmittingReview(true);
    try {
      const updated = await sellerService.updateProfile(toPayload(values));
      setProfile(updated);
      mergeUser({ salespersonProfile: updated });
      const submitted = await sellerService.submitProfile();
      setProfile(submitted);
      mergeUser({ salespersonProfile: submitted });
      setNotice(
        submitted?.alreadyPending
          ? 'Your application is already pending admin review.'
          : 'Your application has been submitted for review.',
      );
    } catch (error) {
      handleApiFailure(error);
    } finally {
      setSubmittingReview(false);
    }
  });

  const statusLabel = profile
    ? SALESPERSON_STATUS_CONTENT[profile.status]?.label || profile.status
    : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-brand-700">Seller workspace</p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-slate-900">Store profile</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Manage the store details customers will see and track your application status.
          </p>
        </div>
        {profile ? <StatusBadge status={profile.status} label={statusLabel} className="self-start" /> : null}
      </div>

      {loading ? <ProfileSkeleton /> : null}

      {!loading && loadError ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card sm:p-8">
          <Alert variant="error" title="We couldn't load your seller profile">
            {loadError}
          </Alert>
          <Button variant="secondary" className="mt-5" onClick={fetchProfile}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Try again
          </Button>
        </section>
      ) : null}

      {!loading && !loadError && profile ? (
        <>
          <StatusBanner profile={profile} />

          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card sm:p-7">
            <h2 className="text-lg font-bold text-slate-900">Store details</h2>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">
              Keep your business information and verification links current. Changes are saved to your application.
            </p>

            {actionError ? (
              <Alert variant="error" className="mt-5">
                {actionError}
              </Alert>
            ) : null}
            {notice ? (
              <Alert variant="success" className="mt-5">
                {notice}
              </Alert>
            ) : null}

            <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-6 space-y-5">
              <div className="grid gap-5 sm:grid-cols-2">
                <FormField
                  label="Business name"
                  htmlFor="sellerBusinessName"
                  error={errors.businessName?.message}
                  required
                  className="sm:col-span-2"
                >
                  <Input
                    id="sellerBusinessName"
                    type="text"
                    autoComplete="organization"
                    placeholder="Your store name"
                    invalid={Boolean(errors.businessName)}
                    aria-describedby={errors.businessName ? 'sellerBusinessName-error' : undefined}
                    disabled={busy}
                    {...register('businessName')}
                  />
                </FormField>

                <FormField
                  label="Business address"
                  htmlFor="sellerBusinessAddress"
                  error={errors.businessAddress?.message}
                  required
                  className="sm:col-span-2"
                >
                  <Input
                    id="sellerBusinessAddress"
                    type="text"
                    autoComplete="street-address"
                    placeholder="Street, shop number, area"
                    invalid={Boolean(errors.businessAddress)}
                    aria-describedby={errors.businessAddress ? 'sellerBusinessAddress-error' : undefined}
                    disabled={busy}
                    {...register('businessAddress')}
                  />
                </FormField>

                <FormField label="City" htmlFor="sellerCity" error={errors.city?.message} required>
                  <Input
                    id="sellerCity"
                    type="text"
                    autoComplete="address-level2"
                    placeholder="e.g. Kathmandu"
                    invalid={Boolean(errors.city)}
                    aria-describedby={errors.city ? 'sellerCity-error' : undefined}
                    disabled={busy}
                    {...register('city')}
                  />
                </FormField>

                <FormField label="Store phone" htmlFor="sellerPhone" error={errors.phone?.message} required>
                  <Input
                    id="sellerPhone"
                    type="tel"
                    autoComplete="tel"
                    placeholder="+977 98XXXXXXXX"
                    invalid={Boolean(errors.phone)}
                    aria-describedby={errors.phone ? 'sellerPhone-error' : undefined}
                    disabled={busy}
                    {...register('phone')}
                  />
                </FormField>

                <FormField
                  label="Store description"
                  htmlFor="sellerDescription"
                  optional
                  error={errors.description?.message}
                  className="sm:col-span-2"
                >
                  <textarea
                    id="sellerDescription"
                    rows={4}
                    placeholder="Tell customers what you sell and what makes your store special."
                    aria-invalid={Boolean(errors.description) || undefined}
                    aria-describedby={errors.description ? 'sellerDescription-error' : undefined}
                    disabled={busy}
                    className={inputClasses(Boolean(errors.description), 'resize-y')}
                    {...register('description')}
                  />
                </FormField>
              </div>

              <div className="border-t border-slate-100 pt-5">
                <FormField label="Verification documents" htmlFor="sellerVerificationDocuments" required>
                  <Controller
                    control={control}
                    name="verificationDocuments"
                    render={({ field }) => (
                      <UrlListField
                        id="sellerVerificationDocuments"
                        value={field.value}
                        onChange={field.onChange}
                        onBlur={field.onBlur}
                        error={documentsError}
                        disabled={busy}
                      />
                    )}
                  />
                </FormField>
              </div>

              <div className="flex flex-col gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs leading-relaxed text-slate-500">
                  Approval and account status are managed by an administrator.
                </p>
                <Button
                  type="submit"
                  loading={isSubmitting}
                  loadingText="Saving…"
                  disabled={!isDirty || busy}
                  className="w-full sm:w-auto"
                >
                  Save changes
                </Button>
              </div>
            </form>

            {canSubmitForReview ? (
              <div className="mt-6 flex flex-col gap-4 rounded-xl border border-amber-200 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
                <div>
                  <h3 className="text-sm font-bold text-amber-950">
                    {profile.status === 'DRAFT' ? 'Ready to submit?' : 'Ready to try again?'}
                  </h3>
                  <p className="mt-1 text-sm leading-relaxed text-amber-900">
                    We will save your latest changes first, then send your application for admin review.
                  </p>
                </div>
                <Button
                  onClick={handleResubmit}
                  loading={submittingReview}
                  loadingText="Submitting…"
                  disabled={isSubmitting}
                  className="w-full shrink-0 sm:w-auto"
                >
                  {profile.status === 'DRAFT' ? 'Submit for review' : 'Save & resubmit'}
                </Button>
              </div>
            ) : null}
          </section>
        </>
      ) : null}
    </div>
  );
}
