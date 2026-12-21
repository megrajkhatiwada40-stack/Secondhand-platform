import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, Store, UserPlus } from 'lucide-react';
import AuthLayout from '../components/layouts/AuthLayout';
import Alert from '../components/ui/Alert';
import Button from '../components/ui/Button';
import FormField from '../components/ui/FormField';
import Input from '../components/ui/Input';
import PasswordInput from '../components/ui/PasswordInput';
import { applyServerFieldErrors, getApiError } from '../lib/errors';
import { formatDuration } from '../lib/format';
import { canAccessPath, getHomePath } from '../lib/roles';
import { loginSchema } from '../lib/schemas/authSchemas';
import { useAuthStore } from '../store/authStore';

export default function LoginPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const login = useAuthStore((state) => state.login);
  const authNotice = useAuthStore((state) => state.authNotice);
  const clearAuthNotice = useAuthStore((state) => state.clearAuthNotice);

  const [notice, setNotice] = useState(location.state?.notice || null);
  const [formError, setFormError] = useState(null);

  const {
    register,
    handleSubmit,
    setError,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: location.state?.email || '',
      password: '',
    },
    mode: 'onTouched',
  });

  useEffect(() => {
    if (authNotice) {
      setNotice(authNotice);
      setFormError(null);
      clearAuthNotice();
    }
  }, [authNotice, clearAuthNotice]);

  const onSubmit = async (values) => {
    setFormError(null);
    clearErrors();
    try {
      const user = await login(values);
      const from = location.state?.from;
      const requestedPath = from?.pathname;
      const destination =
        requestedPath &&
        requestedPath !== '/' &&
        requestedPath !== '/login' &&
        canAccessPath(requestedPath, user.role)
          ? `${requestedPath}${from.search || ''}${from.hash || ''}`
          : getHomePath(user.role);
      navigate(destination, { replace: true });
    } catch (error) {
      const apiError = getApiError(error);
      applyServerFieldErrors(apiError.fieldErrors, setError, ['email', 'password']);

      if (apiError.code === 'ACCOUNT_LOCKED') {
        const retrySeconds = apiError.details?.retryAfterSeconds;
        setFormError(
          retrySeconds
            ? `Too many failed sign-in attempts. Please try again in ${formatDuration(retrySeconds)}.`
            : apiError.message,
        );
      } else if (apiError.code === 'INVALID_CREDENTIALS' && apiError.details?.attemptsRemaining != null) {
        const remaining = apiError.details.attemptsRemaining;
        setFormError(
          `${apiError.message}. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining before the account is temporarily locked.`,
        );
      } else {
        setFormError(apiError.message);
      }
    }
  };

  return (
    <AuthLayout>
      <div className="mb-8">
        <p className="text-sm font-semibold text-brand-700">Welcome back</p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900">Sign in to your account</h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          Access your profile, seller application, and marketplace activity.
        </p>
      </div>

      {notice && !formError ? (
        <Alert variant="success" className="mb-5">
          {notice}
        </Alert>
      ) : null}

      {formError ? (
        <Alert variant="error" className="mb-5">
          {formError}
        </Alert>
      ) : null}

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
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

        <FormField label="Password" htmlFor="password" error={errors.password?.message} required>
          <PasswordInput
            id="password"
            autoComplete="current-password"
            placeholder="Enter your password"
            invalid={Boolean(errors.password)}
            aria-describedby={errors.password ? 'password-error' : undefined}
            {...register('password')}
          />
        </FormField>

        <Button type="submit" size="lg" className="w-full" loading={isSubmitting} loadingText="Signing in…">
          Sign in
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Button>
      </form>

      <div className="mt-8 rounded-2xl border border-slate-200 bg-white/80 p-5 shadow-sm">
        <p className="text-center text-sm font-medium text-slate-600">New to Hamro Naya Bazar?</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <Link
            to="/register"
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition-colors hover:bg-slate-50 hover:text-slate-900"
          >
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            Create an account
          </Link>
          <Link
            to="/register/salesperson"
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition-colors hover:bg-slate-50 hover:text-slate-900"
          >
            <Store className="h-4 w-4" aria-hidden="true" />
            Start selling
          </Link>
        </div>
      </div>
    </AuthLayout>
  );
}
