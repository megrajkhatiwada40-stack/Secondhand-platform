import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, ClipboardCheck } from 'lucide-react';
import AuthLayout from '../components/layouts/AuthLayout';
import Alert from '../components/ui/Alert';
import Button from '../components/ui/Button';
import FormField from '../components/ui/FormField';
import Input from '../components/ui/Input';
import PasswordChecklist from '../components/ui/PasswordChecklist';
import PasswordInput from '../components/ui/PasswordInput';
import UrlListField from '../components/ui/UrlListField';
import { applyServerFieldErrors, getApiError } from '../lib/errors';
import { getFieldErrorMessage } from '../lib/forms';
import { salespersonRegisterSchema } from '../lib/schemas/authSchemas';
import { authService } from '../services/authService';

const DEFAULT_VALUES = {
  fullName: '',
  email: '',
  phone: '',
  businessName: '',
  businessAddress: '',
  city: '',
  description: '',
  verificationDocuments: [''],
  password: '',
  confirmPassword: '',
};

export default function SalespersonRegisterPage() {
  const navigate = useNavigate();
  const [formError, setFormError] = useState(null);
  const [submitted, setSubmitted] = useState(null);

  const {
    register,
    control,
    handleSubmit,
    watch,
    setError,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(salespersonRegisterSchema),
    defaultValues: DEFAULT_VALUES,
    mode: 'onTouched',
  });

  const password = watch('password');
  const documentsError = getFieldErrorMessage(errors.verificationDocuments);

  const onSubmit = async (values) => {
    setFormError(null);
    clearErrors();
    try {
      const payload = {
        fullName: values.fullName,
        email: values.email,
        phone: values.phone,
        businessName: values.businessName,
        businessAddress: values.businessAddress,
        city: values.city,
        ...(values.description?.trim() ? { description: values.description.trim() } : {}),
        verificationDocuments: values.verificationDocuments,
        password: values.password,
      };
      const user = await authService.registerSalesperson(payload);
      setSubmitted({
        email: user.email,
        fullName: user.fullName,
        status: user.salespersonProfile?.status || 'PENDING',
      });
    } catch (error) {
      const apiError = getApiError(error);
      applyServerFieldErrors(apiError.fieldErrors, setError, [
        'fullName',
        'email',
        'phone',
        'businessName',
        'businessAddress',
        'city',
        'description',
        'verificationDocuments',
        'password',
      ]);
      if (apiError.code === 'EMAIL_IN_USE') {
        setError('email', {
          type: 'server',
          message: 'This email is already registered. Try signing in instead.',
        });
      }
      setFormError(apiError.message);
    }
  };

  if (submitted) {
    return (
      <AuthLayout maxWidth="max-w-lg">
        <div className="text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 ring-1 ring-inset ring-amber-200">
            <ClipboardCheck className="h-7 w-7" aria-hidden="true" />
          </div>
          <p className="mt-5 text-sm font-semibold text-brand-700">Application received</p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-slate-900">
            Thanks, {submitted.fullName.split(' ')[0]}!
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-600">
            Your seller account for <span className="font-semibold text-slate-800">{submitted.email}</span> has
            been created. Your application is <span className="font-semibold text-amber-700">pending admin review</span>.
          </p>

          <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4 text-left text-sm text-slate-600">
            <p className="font-semibold text-slate-800">What happens next?</p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>An administrator reviews your store and verification details.</li>
              <li>You can sign in at any time to check your application status.</li>
              <li>Once approved, you can start listing items for sale.</li>
            </ul>
          </div>

          <Button
            size="lg"
            className="mt-7 w-full"
            onClick={() =>
              navigate('/login', {
                replace: true,
                state: {
                  email: submitted.email,
                  notice: 'Seller account created. Sign in to track your application status.',
                },
              })
            }
          >
            Continue to sign in
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
          <p className="mt-5 text-sm text-slate-600">
            Just here to shop?{' '}
            <Link to="/register" className="font-semibold text-brand-700 hover:text-brand-800">
              Create a customer account
            </Link>
          </p>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout maxWidth="max-w-xl">
      <div className="mb-8">
        <p className="text-sm font-semibold text-brand-700">Become a seller</p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900">Open your store</h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          Tell us about your business and share verification links. Every seller is reviewed by an admin before
          their store goes live.
        </p>
      </div>

      {formError ? (
        <Alert variant="error" className="mb-5">
          {formError}
        </Alert>
      ) : null}

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-7">
        <section aria-labelledby="seller-personal-heading">
          <h2 id="seller-personal-heading" className="text-sm font-bold uppercase tracking-wider text-slate-400">
            Your details
          </h2>
          <div className="mt-4 grid gap-5 sm:grid-cols-2">
            <FormField
              label="Full name"
              htmlFor="fullName"
              error={errors.fullName?.message}
              required
              className="sm:col-span-2"
            >
              <Input
                id="fullName"
                type="text"
                autoComplete="name"
                placeholder="e.g. Sita Maharjan"
                invalid={Boolean(errors.fullName)}
                aria-describedby={errors.fullName ? 'fullName-error' : undefined}
                {...register('fullName')}
              />
            </FormField>

            <FormField label="Email address" htmlFor="email" error={errors.email?.message} required>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                invalid={Boolean(errors.email)}
                aria-describedby={errors.email ? 'email-error' : undefined}
                {...register('email')}
              />
            </FormField>

            <FormField label="Phone number" htmlFor="phone" error={errors.phone?.message} required>
              <Input
                id="phone"
                type="tel"
                autoComplete="tel"
                placeholder="+977 98XXXXXXXX"
                invalid={Boolean(errors.phone)}
                aria-describedby={errors.phone ? 'phone-error' : undefined}
                {...register('phone')}
              />
            </FormField>
          </div>
        </section>

        <section aria-labelledby="seller-store-heading">
          <h2 id="seller-store-heading" className="text-sm font-bold uppercase tracking-wider text-slate-400">
            Store details
          </h2>
          <div className="mt-4 grid gap-5 sm:grid-cols-2">
            <FormField
              label="Business name"
              htmlFor="businessName"
              error={errors.businessName?.message}
              required
              className="sm:col-span-2"
            >
              <Input
                id="businessName"
                type="text"
                autoComplete="organization"
                placeholder="e.g. Naya Bazar Electronics & Books"
                invalid={Boolean(errors.businessName)}
                aria-describedby={errors.businessName ? 'businessName-error' : undefined}
                {...register('businessName')}
              />
            </FormField>

            <FormField
              label="Business address"
              htmlFor="businessAddress"
              error={errors.businessAddress?.message}
              required
              className="sm:col-span-2"
            >
              <Input
                id="businessAddress"
                type="text"
                autoComplete="street-address"
                placeholder="e.g. New Road, Shop 12"
                invalid={Boolean(errors.businessAddress)}
                aria-describedby={errors.businessAddress ? 'businessAddress-error' : undefined}
                {...register('businessAddress')}
              />
            </FormField>

            <FormField label="City" htmlFor="city" error={errors.city?.message} required>
              <Input
                id="city"
                type="text"
                autoComplete="address-level2"
                placeholder="e.g. Kathmandu"
                invalid={Boolean(errors.city)}
                aria-describedby={errors.city ? 'city-error' : undefined}
                {...register('city')}
              />
            </FormField>

            <FormField
              label="Store description"
              htmlFor="description"
              optional
              error={errors.description?.message}
              className="sm:col-span-2"
            >
              <textarea
                id="description"
                rows={3}
                placeholder="What do you sell? What makes your store special?"
                aria-invalid={Boolean(errors.description) || undefined}
                aria-describedby={errors.description ? 'description-error' : undefined}
                className={`block w-full resize-y rounded-xl border bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 shadow-sm transition-colors focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/25 ${
                  errors.description ? 'border-red-400' : 'border-slate-300 hover:border-slate-400'
                }`}
                {...register('description')}
              />
            </FormField>
          </div>
        </section>

        <section aria-labelledby="seller-documents-heading">
          <h2 id="seller-documents-heading" className="text-sm font-bold uppercase tracking-wider text-slate-400">
            Verification
          </h2>
          <div className="mt-4">
            <Controller
              control={control}
              name="verificationDocuments"
              render={({ field }) => (
                <FormField
                  label="Verification documents"
                  htmlFor="verificationDocuments"
                  required
                >
                  <UrlListField
                    id="verificationDocuments"
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    error={documentsError}
                    disabled={isSubmitting}
                  />
                </FormField>
              )}
            />
          </div>
        </section>

        <section aria-labelledby="seller-security-heading">
          <h2 id="seller-security-heading" className="text-sm font-bold uppercase tracking-wider text-slate-400">
            Account security
          </h2>
          <div className="mt-4 grid gap-5 sm:grid-cols-2">
            <FormField label="Password" htmlFor="password" error={errors.password?.message} required>
              <PasswordInput
                id="password"
                autoComplete="new-password"
                placeholder="Create a strong password"
                invalid={Boolean(errors.password)}
                aria-describedby={errors.password ? 'password-error' : undefined}
                {...register('password')}
              />
            </FormField>

            <FormField
              label="Confirm password"
              htmlFor="confirmPassword"
              error={errors.confirmPassword?.message}
              required
            >
              <PasswordInput
                id="confirmPassword"
                autoComplete="new-password"
                placeholder="Re-enter your password"
                invalid={Boolean(errors.confirmPassword)}
                aria-describedby={errors.confirmPassword ? 'confirmPassword-error' : undefined}
                {...register('confirmPassword')}
              />
            </FormField>

            <div className="sm:col-span-2">
              <PasswordChecklist password={password} className="mt-0" />
            </div>
          </div>
        </section>

        <Button
          type="submit"
          size="lg"
          className="w-full"
          loading={isSubmitting}
          loadingText="Creating seller account…"
        >
          Submit seller application
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-slate-600">
        Already have an account?{' '}
        <Link to="/login" className="font-semibold text-brand-700 hover:text-brand-800">
          Sign in
        </Link>
      </p>
      <p className="mt-2 text-center text-sm text-slate-600">
        Just here to shop?{' '}
        <Link to="/register" className="font-semibold text-brand-700 hover:text-brand-800">
          Create a customer account
        </Link>
      </p>
    </AuthLayout>
  );
}
