import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import Alert from '../ui/Alert';
import Button from '../ui/Button';
import FormField from '../ui/FormField';
import Input from '../ui/Input';
import Modal from '../ui/Modal';
import { applyServerFieldErrors, getApiError } from '../../lib/errors';
import { addressSchema } from '../../lib/schemas/customerSchemas';
import { customerService } from '../../services/customerService';

const EMPTY_ADDRESS = {
  label: 'Home',
  fullName: '',
  phone: '',
  line1: '',
  line2: '',
  city: '',
  state: '',
  postalCode: '',
  country: 'Nepal',
  isDefault: false,
};

const SERVER_FIELDS = [
  'label',
  'fullName',
  'phone',
  'line1',
  'line2',
  'city',
  'state',
  'postalCode',
  'country',
  'isDefault',
];

export default function AddressFormModal({
  open,
  address = null,
  initialValues = null,
  onClose,
  onSaved,
}) {
  const editing = Boolean(address?.id);
  const [formError, setFormError] = useState(null);

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(addressSchema),
    defaultValues: EMPTY_ADDRESS,
    mode: 'onTouched',
  });

  useEffect(() => {
    if (!open) return;
    reset({
      label: address?.label || 'Home',
      fullName: address?.fullName || initialValues?.fullName || '',
      phone: address?.phone || initialValues?.phone || '',
      line1: address?.line1 || '',
      line2: address?.line2 || '',
      city: address?.city || '',
      state: address?.state || '',
      postalCode: address?.postalCode || '',
      country: address?.country || 'Nepal',
      isDefault: editing ? Boolean(address?.isDefault) : false,
    });
    setFormError(null);
  }, [open, address, initialValues, editing, reset]);

  const isEditingDefault = editing && Boolean(address?.isDefault);

  const handleClose = () => {
    if (isSubmitting) return;
    onClose?.();
  };

  const onSubmit = async (values) => {
    if (isSubmitting) return;
    setFormError(null);
    const payload = {
      label: values.label.trim() || 'Home',
      fullName: values.fullName.trim(),
      phone: values.phone.trim(),
      line1: values.line1.trim(),
      line2: values.line2.trim() || null,
      city: values.city.trim(),
      state: values.state.trim() || null,
      postalCode: values.postalCode.trim() || null,
      country: values.country.trim(),
      ...(isEditingDefault
        ? { isDefault: true }
        : values.isDefault
          ? { isDefault: true }
          : editing
            ? { isDefault: false }
            : {}),
    };

    try {
      const saved = editing
        ? await customerService.updateAddress(address.id, payload)
        : await customerService.createAddress(payload);
      onSaved?.(saved, { editing });
    } catch (error) {
      const apiError = getApiError(error);
      const mapped = applyServerFieldErrors(apiError.fieldErrors, setError, SERVER_FIELDS);
      if (!(apiError.code === 'VALIDATION_ERROR' && mapped > 0)) {
        setFormError(apiError.message);
      }
    }
  };

  return (
    <Modal
      open={open}
      title={editing ? 'Edit delivery address' : 'Add delivery address'}
      description="We use this address to deliver your orders. You can change it at checkout."
      onClose={handleClose}
      maxWidth="max-w-xl"
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        {formError ? (
          <Alert variant="error" className="mb-4">
            {formError}
          </Alert>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            label="Address label"
            htmlFor="address-label"
            error={errors.label?.message}
            hint="e.g. Home, Office"
            optional
            className="sm:col-span-2"
          >
            <Input
              id="address-label"
              type="text"
              autoComplete="off"
              placeholder="Home"
              maxLength={40}
              invalid={Boolean(errors.label)}
              aria-describedby={errors.label ? 'address-label-error' : undefined}
              disabled={isSubmitting}
              {...register('label')}
            />
          </FormField>

          <FormField
            label="Full name"
            htmlFor="address-fullName"
            error={errors.fullName?.message}
            required
          >
            <Input
              id="address-fullName"
              type="text"
              autoComplete="name"
              placeholder="Recipient's full name"
              invalid={Boolean(errors.fullName)}
              aria-describedby={errors.fullName ? 'address-fullName-error' : undefined}
              disabled={isSubmitting}
              {...register('fullName')}
            />
          </FormField>

          <FormField
            label="Phone number"
            htmlFor="address-phone"
            error={errors.phone?.message}
            required
          >
            <Input
              id="address-phone"
              type="tel"
              autoComplete="tel"
              placeholder="+977 98XXXXXXXX"
              invalid={Boolean(errors.phone)}
              aria-describedby={errors.phone ? 'address-phone-error' : undefined}
              disabled={isSubmitting}
              {...register('phone')}
            />
          </FormField>

          <FormField
            label="Address line 1"
            htmlFor="address-line1"
            error={errors.line1?.message}
            required
            className="sm:col-span-2"
          >
            <Input
              id="address-line1"
              type="text"
              autoComplete="address-line1"
              placeholder="Street, house or landmark"
              invalid={Boolean(errors.line1)}
              aria-describedby={errors.line1 ? 'address-line1-error' : undefined}
              disabled={isSubmitting}
              {...register('line1')}
            />
          </FormField>

          <FormField
            label="Address line 2"
            htmlFor="address-line2"
            error={errors.line2?.message}
            optional
            className="sm:col-span-2"
          >
            <Input
              id="address-line2"
              type="text"
              autoComplete="address-line2"
              placeholder="Apartment, floor or area"
              invalid={Boolean(errors.line2)}
              aria-describedby={errors.line2 ? 'address-line2-error' : undefined}
              disabled={isSubmitting}
              {...register('line2')}
            />
          </FormField>

          <FormField label="City" htmlFor="address-city" error={errors.city?.message} required>
            <Input
              id="address-city"
              type="text"
              autoComplete="address-level2"
              placeholder="e.g. Kathmandu"
              invalid={Boolean(errors.city)}
              aria-describedby={errors.city ? 'address-city-error' : undefined}
              disabled={isSubmitting}
              {...register('city')}
            />
          </FormField>

          <FormField
            label="State or province"
            htmlFor="address-state"
            error={errors.state?.message}
            optional
          >
            <Input
              id="address-state"
              type="text"
              autoComplete="address-level1"
              placeholder="e.g. Bagmati"
              invalid={Boolean(errors.state)}
              aria-describedby={errors.state ? 'address-state-error' : undefined}
              disabled={isSubmitting}
              {...register('state')}
            />
          </FormField>

          <FormField
            label="Postal code"
            htmlFor="address-postalCode"
            error={errors.postalCode?.message}
            optional
          >
            <Input
              id="address-postalCode"
              type="text"
              autoComplete="postal-code"
              placeholder="e.g. 44600"
              invalid={Boolean(errors.postalCode)}
              aria-describedby={errors.postalCode ? 'address-postalCode-error' : undefined}
              disabled={isSubmitting}
              {...register('postalCode')}
            />
          </FormField>

          <FormField
            label="Country"
            htmlFor="address-country"
            error={errors.country?.message}
            required
          >
            <Input
              id="address-country"
              type="text"
              autoComplete="country-name"
              placeholder="Nepal"
              invalid={Boolean(errors.country)}
              aria-describedby={errors.country ? 'address-country-error' : undefined}
              disabled={isSubmitting}
              {...register('country')}
            />
          </FormField>
        </div>

        <label
          htmlFor="address-isDefault"
          className="mt-5 flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-3"
        >
          <input
            id="address-isDefault"
            type="checkbox"
            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-700 focus:ring-brand-500"
            disabled={isSubmitting || isEditingDefault}
            {...register('isDefault')}
          />
          <span className="text-sm text-slate-700">
            <span className="block font-semibold text-slate-900">
              Use as my default delivery address
            </span>
            <span className="mt-0.5 block text-xs leading-relaxed text-slate-500">
              {isEditingDefault
                ? 'This is already your default address. Set another address as default to change it.'
                : 'The default address is preselected at checkout.'}
            </span>
          </span>
        </label>

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={handleClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" loading={isSubmitting} loadingText="Saving…">
            {editing ? 'Save address' : 'Add address'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
