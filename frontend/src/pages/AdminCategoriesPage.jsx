import { useCallback, useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { FolderTree, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import Alert from '../components/ui/Alert';
import Button from '../components/ui/Button';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import EmptyState from '../components/ui/EmptyState';
import FormField from '../components/ui/FormField';
import Modal from '../components/ui/Modal';
import { PageLoader } from '../components/ui/Loading';
import { useToast } from '../components/ui/ToastProvider';
import { AdminErrorState, AdminPageHeader, AdminStatusBadge } from '../components/admin/AdminUI';
import { getApiError, applyServerFieldErrors } from '../lib/errors';
import { getFieldErrorMessage } from '../lib/forms';
import { formatDate } from '../lib/format';
import { getCategoryDepth, getCategoryParentOptions } from '../lib/admin';
import { categorySchema } from '../lib/schemas/adminSchemas';
import { adminService } from '../services/adminService';

const EMPTY_FORM = {
  name: '',
  slug: '',
  description: '',
  imageUrl: '',
  parentId: '',
  isActive: true,
  sortOrder: 0,
};

export default function AdminCategoriesPage() {
  const toast = useToast();
  const [categories, setCategories] = useState([]);
  const [status, setStatus] = useState('loading');
  const [loadError, setLoadError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [modalError, setModalError] = useState(null);
  const [togglingId, setTogglingId] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(categorySchema),
    defaultValues: EMPTY_FORM,
    mode: 'onTouched',
  });

  const load = useCallback(async ({ silent = false } = {}) => {
    if (silent) setRefreshing(true);
    else {
      setStatus('loading');
      setLoadError(null);
    }
    try {
      const data = await adminService.getCategories();
      setCategories(Array.isArray(data) ? data : []);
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

  const parentOptions = useMemo(
    () => getCategoryParentOptions(categories, editing?.id || null),
    [categories, editing],
  );
  const nameById = useMemo(
    () => new Map(categories.map((category) => [category.id, category.name])),
    [categories],
  );

  const openCreate = () => {
    setEditing(null);
    setModalError(null);
    reset(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (category) => {
    setEditing(category);
    setModalError(null);
    reset({
      name: category.name || '',
      slug: category.slug || '',
      description: category.description || '',
      imageUrl: category.imageUrl || '',
      parentId: category.parentId || '',
      isActive: Boolean(category.isActive),
      sortOrder: category.sortOrder ?? 0,
    });
    setModalOpen(true);
  };

  const closeModal = () => {
    if (!isSubmitting) setModalOpen(false);
  };

  const onSubmit = async (values) => {
    setModalError(null);
    const slug = values.slug.trim();
    const payload = {
      name: values.name.trim(),
      ...(slug ? { slug } : {}),
      description: values.description.trim() || null,
      imageUrl: values.imageUrl.trim() || null,
      parentId: values.parentId || null,
      isActive: Boolean(values.isActive),
      sortOrder: Number(values.sortOrder),
    };
    try {
      if (editing) {
        await adminService.updateCategory(editing.id, payload);
        toast.success('Category updated.');
      } else {
        await adminService.createCategory(payload);
        toast.success('Category created.');
      }
      setModalOpen(false);
      await load({ silent: true });
    } catch (error) {
      const apiError = getApiError(error);
      const mapped = applyServerFieldErrors(apiError.fieldErrors, setError, [
        'name',
        'slug',
        'description',
        'imageUrl',
        'parentId',
        'isActive',
        'sortOrder',
      ]);
      if (!(apiError.code === 'VALIDATION_ERROR' && mapped > 0)) {
        setModalError(apiError.message || 'This category could not be saved.');
      }
    }
  };

  const handleToggle = async (category) => {
    if (togglingId) return;
    setTogglingId(category.id);
    try {
      await adminService.updateCategory(category.id, { isActive: !category.isActive });
      toast.success(category.isActive ? 'Category deactivated.' : 'Category activated.');
      await load({ silent: true });
    } catch (error) {
      toast.error(getApiError(error).message || 'This category could not be updated.');
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleting || deleteBusy) return;
    setDeleteBusy(true);
    try {
      await adminService.deleteCategory(deleting.id);
      setDeleting(null);
      toast.success('Category deleted.');
      await load({ silent: true });
    } catch (error) {
      toast.error(getApiError(error).message || 'This category could not be deleted.');
      setDeleting(null);
    } finally {
      setDeleteBusy(false);
    }
  };

  if (status === 'loading') return <PageLoader label="Loading categories…" />;
  if (status === 'error') {
    return (
      <AdminErrorState
        title="We couldn't load categories"
        error={loadError}
        onRetry={() => load()}
      />
    );
  }

  return (
    <div className="space-y-5">
      <AdminPageHeader
        eyebrow="Catalog"
        title="Categories"
        description="Create, reorder, activate or deactivate the category tree used by sellers and shoppers. Deletion is only available for unused categories."
        actions={
          <>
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
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              New category
            </Button>
          </>
        }
      />

      {categories.length === 0 ? (
        <EmptyState
          icon={FolderTree}
          title="No categories yet"
          description="Create the first category so sellers can list products."
          action={
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              New category
            </Button>
          }
        />
      ) : (
        <ul className="space-y-3">
          {categories.map((category) => {
            const depth = getCategoryDepth(categories, category);
            const unused =
              Number(category.totalProducts) === 0 && Number(category.childrenCount) === 0;
            return (
              <li
                key={category.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card sm:p-5"
                style={{ marginLeft: `${Math.min(depth, 3) * 12}px` }}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-extrabold text-slate-900">{category.name}</p>
                      <AdminStatusBadge
                        status={category.isActive ? 'ACTIVE' : 'INACTIVE'}
                        label={category.isActive ? 'Active' : 'Inactive'}
                      />
                      {depth > 0 ? (
                        <span className="text-[11px] font-medium text-slate-400">
                          under {nameById.get(category.parentId) || 'parent category'}
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 break-all text-xs text-slate-600">/{category.slug}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      Sort {Number(category.sortOrder) || 0} ·{' '}
                      {Number(category.totalProducts) || 0} product
                      {Number(category.totalProducts) === 1 ? '' : 's'} ·{' '}
                      {Number(category.childrenCount) || 0} subcategor
                      {Number(category.childrenCount) === 1 ? 'y' : 'ies'} · Updated{' '}
                      {formatDate(category.updatedAt || category.createdAt)}
                    </p>
                    {category.description ? (
                      <p className="mt-1 text-xs leading-relaxed text-slate-600">
                        {category.description}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => openEdit(category)}
                      aria-label={`Edit ${category.name}`}
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      Edit
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => handleToggle(category)}
                      loading={togglingId === category.id}
                      loadingText="Saving…"
                      aria-label={`${category.isActive ? 'Deactivate' : 'Activate'} ${category.name}`}
                    >
                      {category.isActive ? 'Deactivate' : 'Activate'}
                    </Button>
                    {unused ? (
                      <Button
                        variant="outlineDanger"
                        size="sm"
                        onClick={() => setDeleting(category)}
                        aria-label={`Delete ${category.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Delete
                      </Button>
                    ) : null}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <Modal
        open={modalOpen}
        title={editing ? 'Edit category' : 'New category'}
        description={
          editing
            ? 'Changes apply immediately to the category tree and catalog.'
            : 'Add a category shoppers and sellers can use for listings.'
        }
        onClose={closeModal}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSubmit(onSubmit)} noValidate>
          {modalError ? (
            <Alert variant="error" className="mb-4">
              {modalError}
            </Alert>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Name" htmlFor="category-name" error={errors.name?.message} required>
              <input
                id="category-name"
                type="text"
                maxLength={80}
                disabled={isSubmitting}
                className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 disabled:bg-slate-50"
                {...register('name')}
              />
            </FormField>
            <FormField
              label="Slug"
              htmlFor="category-slug"
              optional
              hint="Generated if blank"
              error={errors.slug?.message}
            >
              <input
                id="category-slug"
                type="text"
                maxLength={80}
                disabled={isSubmitting}
                placeholder="e.g. mobiles-tablets"
                className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 disabled:bg-slate-50"
                {...register('slug')}
              />
            </FormField>
            <FormField
              label="Parent category"
              htmlFor="category-parent"
              optional
              error={errors.parentId?.message}
            >
              <select
                id="category-parent"
                disabled={isSubmitting}
                className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 disabled:bg-slate-50"
                {...register('parentId')}
              >
                <option value="">No parent (top level)</option>
                {parentOptions.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Sort order" htmlFor="category-sort" error={errors.sortOrder?.message}>
              <input
                id="category-sort"
                type="number"
                min="0"
                max="9999"
                step="1"
                disabled={isSubmitting}
                className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 disabled:bg-slate-50"
                {...register('sortOrder')}
              />
            </FormField>
            <FormField
              label="Image URL"
              htmlFor="category-image"
              optional
              error={getFieldErrorMessage(errors.imageUrl)}
              className="sm:col-span-2"
            >
              <input
                id="category-image"
                type="url"
                disabled={isSubmitting}
                placeholder="https://..."
                className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 disabled:bg-slate-50"
                {...register('imageUrl')}
              />
            </FormField>
            <FormField
              label="Description"
              htmlFor="category-description"
              optional
              error={errors.description?.message}
              className="sm:col-span-2"
            >
              <textarea
                id="category-description"
                rows={3}
                maxLength={1000}
                disabled={isSubmitting}
                className="block w-full resize-y rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 disabled:bg-slate-50"
                {...register('description')}
              />
            </FormField>
          </div>
          <label className="mt-4 flex items-center gap-2 text-sm font-semibold text-slate-700">
            <input
              type="checkbox"
              disabled={isSubmitting}
              className="h-4 w-4 rounded border-slate-300 text-brand-700 focus:ring-brand-500"
              {...register('isActive')}
            />
            Active (visible to sellers and shoppers)
          </label>
          <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={closeModal} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button type="submit" loading={isSubmitting} loadingText="Saving…">
              {editing ? 'Save category' : 'Create category'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete this category?"
        description={
          deleting
            ? `${deleting.name} has no products or subcategories. This permanently removes it.`
            : ''
        }
        confirmLabel="Delete category"
        loading={deleteBusy}
        onClose={() => {
          if (!deleteBusy) setDeleting(null);
        }}
        onConfirm={handleDelete}
      />
    </div>
  );
}
