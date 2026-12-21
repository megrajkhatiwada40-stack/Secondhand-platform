import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import AuthLayout from '../components/layouts/AuthLayout';
import Alert from '../components/ui/Alert';
import Button from '../components/ui/Button';
import FormField from '../components/ui/FormField';
import Input from '../components/ui/Input';
import PasswordChecklist from '../components/ui/PasswordChecklist';
import PasswordInput from '../components/ui/PasswordInput';
import { applyServerFieldErrors, getApiError } from '../lib/errors';
import { customerRegisterSchema } from '../lib/schemas/authSchemas';
import { authService } from '../services/authService';

export default function RegisterPage() {
  const navigate = useNavigate();
  const [formError, setFormError] = useState(null);
  const [registered, setRegistered] = useState(null);

  const {
    register,
    handleSubmit,
    watch,
    setError,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(customerRegisterSchema),
    defaultValues: {
      fullName: '',
      email: '',
      phone: '',
      password: '',
      confirmPassword: '',
    },
    mode: 'onTouched',
  });

  const password = watch('password');

  const onSubmit = async (values) => {
    setFormError(null);
    clearErrors();
    try {
      const payload = {
        fullName: values.fullName,
        email: values.email,
        password: values.password,
        ...(values.phone ? { phone: values.phone } : {}),
      };
      const user = await authService.registerCustomer(payload);
      setRegistered({ email: user.email, fullName: user.fullName });
    } catch (error) {
      const apiError = getApiError(error);
      applyServerFieldErrors(apiError.fieldErrors, setError, [
        'fullName',
        'email',
        'phone',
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

  if (registered) {
    return (
      <AuthLayout>
        <div className="text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 ring-1 ring-inset ring-emerald-200">
            <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
          </div>
          <h1 className="mt-5 text-3xl font-extrabold tracking-tight text-slate-900">
            Welcome to the bazaar{registered.fullName ? `, ${registered.fullName.split(' ')[0]}` : ''}!
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Your customer account is ready. Sign in with{' '}
            <span className="font-semibold text-slate-800">{registered.email}</span> to get started.
          </p>
          <Button
            size="lg"
            className="mt-7 w-full"
            onClick={() =>
              navigate('/login', {
                replace: true,
                state: {
                  email: registered.email,
                  notice: 'Account created successfully. Sign in to continue.',
                },
              })
            }
          >
            Continue to sign in
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
          <p className="mt-5 text-sm text-slate-600">
            Want to sell on the marketplace?{' '}
            <Link to="/register/salesperson" className="font-semibold text-brand-700 hover:text-brand-800">
              Apply as a seller
            </Link>
          </p>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout>
      <div className="mb-8">
        <p className="text-sm font-semibold text-brand-700">Join the marketplace</p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900">Create your account</h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          Save your favourite finds, check out securely, and give quality items a second life.
        </p>
      </div>

      {formError ? (
        <Alert variant="error" className="mb-5">
          {formError}
        </Alert>
      ) : null}

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
        <FormField label="Full name" htmlFor="fullName" error={errors.fullName?.message} required>
          <Input
            id="fullName"
            type="text"
            autoComplete="name"
            placeholder="e.g. Aarav Sharma"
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

        <FormField
          label="Phone number"
          htmlFor="phone"
          optional
          error={errors.phone?.message}
          hint="For order updates"
        >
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

        <FormField label="Password" htmlFor="password" error={errors.password?.message} required>
          <PasswordInput
            id="password"
            autoComplete="new-password"
            placeholder="Create a strong password"
            invalid={Boolean(errors.password)}
            aria-describedby={errors.password ? 'password-error' : undefined}
            {...register('password')}
          />
          <PasswordChecklist password={password} />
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

        <Button type="submit" size="lg" className="w-full" loading={isSubmitting} loadingText="Creating account…">
          Create account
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
        Want to sell instead?{' '}
        <Link to="/register/salesperson" className="font-semibold text-brand-700 hover:text-brand-800">
          Apply as a seller
        </Link>
      </p>
    </AuthLayout>
  );
}
