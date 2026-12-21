import { useCallback, useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Megaphone, RefreshCw, Save, Send, Settings, Undo2 } from 'lucide-react';
import Alert from '../components/ui/Alert';
import Button from '../components/ui/Button';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import EmptyState from '../components/ui/EmptyState';
import FormField from '../components/ui/FormField';
import { PageLoader } from '../components/ui/Loading';
import { useToast } from '../components/ui/ToastProvider';
import { AdminErrorState, AdminPageHeader } from '../components/admin/AdminUI';
import {
  formatSettingDisplay,
  getSettingDraft,
  getSettingMeta,
  validateSettingDraft,
} from '../lib/admin';
import { applyServerFieldErrors, getApiError } from '../lib/errors';
import { announcementSchema } from '../lib/schemas/adminSchemas';
import { adminService } from '../services/adminService';

const AUDIENCE_LABELS = {
  ALL: 'All active users',
  USER: 'Customers only',
  SALESPERSON: 'Sellers only',
};

const EMPTY_ANNOUNCEMENT = { title: '', body: '', audience: 'ALL' };

export default function AdminSettingsPage() {
  const toast = useToast();
  const [settings, setSettings] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [fieldErrors, setFieldErrors] = useState({});
  const [status, setStatus] = useState('loading');
  const [loadError, setLoadError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [savingKey, setSavingKey] = useState(null);
  const [pendingMaintenance, setPendingMaintenance] = useState(null);
  const [lastAnnouncement, setLastAnnouncement] = useState(null);

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(announcementSchema),
    defaultValues: EMPTY_ANNOUNCEMENT,
    mode: 'onTouched',
  });

  const load = useCallback(async ({ silent = false } = {}) => {
    if (silent) setRefreshing(true);
    else {
      setStatus('loading');
      setLoadError(null);
    }
    try {
      const data = await adminService.getSettings();
      const list = Array.isArray(data) ? data : [];
      setSettings(list);
      setDrafts(
        Object.fromEntries(list.map((setting) => [setting.key, getSettingDraft(setting)])),
      );
      setStatus('ready');
    } catch (error) {
      if (!silent) {
        setLoadError(getApiError(error));
        setStatus('error');
      }
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const maintenanceSetting = useMemo(
    () => settings.find((setting) => setting.key === 'maintenance_mode'),
    [settings],
  );

  const saveSetting = async (key, value) => {
    if (savingKey) return;
    setSavingKey(key);
    setFieldErrors((previous) => ({ ...previous, [key]: null }));
    try {
      const updated = await adminService.updateSetting(key, { value });
      setSettings((previous) =>
        previous.map((setting) =>
          setting.key === key ? { ...setting, ...updated, value: updated?.value ?? value } : setting,
        ),
      );
      setDrafts((previous) => ({
        ...previous,
        [key]: getSettingDraft({ value: updated?.value ?? value }),
      }));
      toast.success('Setting saved.');
    } catch (error) {
      const apiError = getApiError(error);
      setFieldErrors((previous) => ({
        ...previous,
        [key]: apiError.message || 'This setting could not be saved.',
      }));
      if (error?.response?.data?.details?.hint) {
        setSettings((previous) =>
          previous.map((setting) =>
            setting.key === key
              ? { ...setting, hint: error.response.data.details.hint }
              : setting,
          ),
        );
      }
    } finally {
      setSavingKey(null);
    }
  };

  const handleSaveSetting = async (setting) => {
    const key = setting.key;
    const draft = drafts[key];
    const result = validateSettingDraft(key, draft);
    if (!result.ok) {
      setFieldErrors((previous) => ({ ...previous, [key]: result.message }));
      return;
    }
    if (key === 'maintenance_mode' && result.value === true && setting.value !== true) {
      setPendingMaintenance({ key, value: true });
      return;
    }
    await saveSetting(key, result.value);
  };

  const confirmMaintenance = async () => {
    if (!pendingMaintenance) return;
    const pending = pendingMaintenance;
    await saveSetting(pending.key, pending.value);
    setPendingMaintenance(null);
  };

  const onSubmitAnnouncement = async (values) => {
    setLastAnnouncement(null);
    try {
      const result = await adminService.createAnnouncement({
        title: values.title.trim(),
        body: values.body.trim(),
        audience: values.audience,
      });
      const sent = Number(result?.sent) || 0;
      setLastAnnouncement({ sent, audience: result?.audience || values.audience });
      toast.success(
        sent > 0
          ? `Announcement sent to ${sent} recipient${sent === 1 ? '' : 's'}.`
          : 'Announcement saved, but no active recipients matched this audience.',
      );
      reset(EMPTY_ANNOUNCEMENT);
    } catch (error) {
      const apiError = getApiError(error);
      const mapped = applyServerFieldErrors(apiError.fieldErrors, setError, [
        'title',
        'body',
        'audience',
      ]);
      if (!(apiError.code === 'VALIDATION_ERROR' && mapped > 0)) {
        setError('root', {
          message: apiError.message || 'This announcement could not be sent.',
        });
      }
    }
  };

  if (status === 'loading') return <PageLoader label="Loading platform settings…" />;
  if (status === 'error') {
    return (
      <AdminErrorState
        title="We couldn't load platform settings"
        error={loadError}
        onRetry={() => load()}
      />
    );
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        eyebrow="Platform"
        title="Settings"
        description="Tune commission, delivery, returns and public contact details. Changes are validated by the server and recorded in the audit log."
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => load({ silent: true })}
            loading={refreshing}
            loadingText="Refreshing…"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </Button>
        }
      />

      {settings.length === 0 ? (
        <EmptyState
          icon={Settings}
          title="No settings available"
          description="The server did not return any configurable platform settings."
        />
      ) : (
        <section aria-labelledby="admin-settings-heading" className="space-y-3">
          <h2 id="admin-settings-heading" className="text-lg font-extrabold tracking-tight text-slate-900">
            Platform configuration
          </h2>
          {settings.map((setting) => {
            const meta = getSettingMeta(setting);
            const draft = drafts[setting.key];
            const savedDraft = getSettingDraft(setting);
            const dirty = String(draft) !== String(savedDraft);
            const error = fieldErrors[setting.key];
            const inputId = `admin-setting-${setting.key}`;
            return (
              <div
                key={setting.key}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card sm:p-5"
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-extrabold text-slate-900">{meta.label}</h3>
                      <code className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-500">
                        {setting.key}
                      </code>
                      {setting.key === 'maintenance_mode' && setting.value === true ? (
                        <span className="rounded-full bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 ring-1 ring-inset ring-red-600/20">
                          Active
                        </span>
                      ) : null}
                    </div>
                    {setting.description ? (
                      <p className="mt-1 text-xs leading-relaxed text-slate-600">
                        {setting.description}
                      </p>
                    ) : null}
                    <p className="mt-1 text-xs text-slate-500">
                      Current value: <span className="font-semibold text-slate-700">
                        {formatSettingDisplay(setting.key, setting.value)}
                      </span>
                      {' · '}Default:{' '}
                      <span className="font-semibold text-slate-700">
                        {formatSettingDisplay(setting.key, setting.defaultValue)}
                      </span>
                    </p>
                    {setting.hint ? (
                      <p className="mt-1 text-[11px] text-slate-400">Expected: {setting.hint}</p>
                    ) : null}
                  </div>
                  <div className="w-full shrink-0 lg:w-80">
                    {meta.inputType === 'boolean' ? (
                      <label
                        htmlFor={inputId}
                        className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm font-semibold text-slate-700"
                      >
                        <input
                          id={inputId}
                          type="checkbox"
                          checked={Boolean(draft)}
                          disabled={savingKey === setting.key}
                          onChange={(event) =>
                            setDrafts((previous) => ({
                              ...previous,
                              [setting.key]: event.target.checked,
                            }))
                          }
                          className="h-4 w-4 rounded border-slate-300 text-brand-700 focus:ring-brand-500"
                        />
                        Enabled
                      </label>
                    ) : (
                      <>
                        <label
                          htmlFor={inputId}
                          className="mb-1.5 block text-xs font-semibold text-slate-600"
                        >
                          Value
                        </label>
                        <input
                          id={inputId}
                          type={meta.inputType}
                          value={draft ?? ''}
                          min={setting.key === 'return_window_days' ? 0 : 0}
                          max={setting.key === 'commission_rate' ? 1 : setting.key === 'return_window_days' ? 365 : undefined}
                          step={meta.inputType === 'number' ? 'any' : undefined}
                          disabled={savingKey === setting.key}
                          onChange={(event) =>
                            setDrafts((previous) => ({
                              ...previous,
                              [setting.key]: event.target.value,
                            }))
                          }
                          className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 disabled:bg-slate-50"
                        />
                        {setting.key === 'commission_rate' ? (
                          <p className="mt-1 text-[11px] text-slate-500">
                            0.1 means 10%. Stored as a decimal between 0 and 1.
                          </p>
                        ) : null}
                      </>
                    )}
                    {error ? (
                      <p role="alert" className="mt-2 text-xs font-medium text-red-700">
                        {error}
                      </p>
                    ) : null}
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        onClick={() => handleSaveSetting(setting)}
                        loading={savingKey === setting.key}
                        loadingText="Saving…"
                        disabled={!dirty || Boolean(savingKey)}
                      >
                        <Save className="h-3.5 w-3.5" aria-hidden="true" />
                        Save setting
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={dirty || savingKey === setting.key}
                        onClick={() =>
                          setDrafts((previous) => ({
                            ...previous,
                            [setting.key]: getSettingDraft(setting),
                          }))
                        }
                      >
                        <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Discard changes
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </section>
      )}

      {maintenanceSetting?.value === true ? (
        <Alert variant="warning" title="Maintenance mode is on">
          Only administrators can call most API endpoints while maintenance mode is enabled. Shoppers
          and sellers are blocked until an administrator turns it off.
        </Alert>
      ) : null}

      <section
        aria-labelledby="admin-announcement-heading"
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6"
      >
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
            <Megaphone className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 id="admin-announcement-heading" className="text-lg font-extrabold tracking-tight text-slate-900">
              Send an announcement
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">
              Creates an in-app notification for every active account in the selected audience. This
              cannot be undone or recalled.
            </p>
          </div>
        </div>

        {lastAnnouncement ? (
          <Alert variant="success" className="mt-4">
            Announcement delivered to {lastAnnouncement.sent} recipient
            {lastAnnouncement.sent === 1 ? '' : 's'} ({AUDIENCE_LABELS[lastAnnouncement.audience] || lastAnnouncement.audience}).
          </Alert>
        ) : null}

        <form onSubmit={handleSubmit(onSubmitAnnouncement)} noValidate className="mt-5 space-y-4">
          {errors.root?.message ? (
            <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              {errors.root.message}
            </p>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label="Title"
              htmlFor="announcement-title"
              error={errors.title?.message}
              required
            >
              <input
                id="announcement-title"
                type="text"
                maxLength={120}
                disabled={isSubmitting}
                placeholder="e.g. Dashain delivery schedule"
                className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 disabled:bg-slate-50"
                {...register('title')}
              />
            </FormField>
            <FormField
              label="Audience"
              htmlFor="announcement-audience"
              error={errors.audience?.message}
              required
            >
              <select
                id="announcement-audience"
                disabled={isSubmitting}
                className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 disabled:bg-slate-50"
                {...register('audience')}
              >
                {Object.entries(AUDIENCE_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField
              label="Message"
              htmlFor="announcement-body"
              error={errors.body?.message}
              required
              className="sm:col-span-2"
            >
              <textarea
                id="announcement-body"
                rows={4}
                maxLength={2000}
                disabled={isSubmitting}
                placeholder="Write the notification message recipients will see."
                className="block w-full resize-y rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 disabled:bg-slate-50"
                {...register('body')}
              />
            </FormField>
          </div>
          <div className="flex justify-end">
            <Button type="submit" loading={isSubmitting} loadingText="Sending…">
              <Send className="h-4 w-4" aria-hidden="true" />
              Send announcement
            </Button>
          </div>
        </form>
      </section>

      <ConfirmDialog
        open={Boolean(pendingMaintenance)}
        title="Enable maintenance mode?"
        description="While enabled, only administrators can access most API endpoints. Shoppers and sellers will be blocked from using the marketplace until you turn it off."
        confirmLabel="Enable maintenance mode"
        loading={Boolean(savingKey)}
        onClose={() => {
          if (!savingKey) setPendingMaintenance(null);
        }}
        onConfirm={confirmMaintenance}
      />
    </div>
  );
}
