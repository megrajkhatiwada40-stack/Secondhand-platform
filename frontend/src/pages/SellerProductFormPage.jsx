import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Archive,
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  Package,
  RefreshCw,
  Save,
  Send,
} from 'lucide-react';
import Alert from '../components/ui/Alert';
import Button, { buttonClasses } from '../components/ui/Button';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import FormField from '../components/ui/FormField';
import Input, { inputClasses } from '../components/ui/Input';
import { PageLoader } from '../components/ui/Loading';
import UrlListField from '../components/ui/UrlListField';
import { useToast } from '../components/ui/ToastProvider';
import { ProductStatusBadge, SellerApprovalNotice, SellerStatCard } from '../components/seller/SellerUI';
import { applyServerFieldErrors, getApiError } from '../lib/errors';
import { getFieldErrorMessage } from '../lib/forms';
import { formatPrice, PRODUCT_CONDITIONS } from '../lib/marketplace';
import { productSchema } from '../lib/schemas/sellerSchemas';
import { isValidHttpUrl } from '../lib/schemas/authSchemas';
import { sellerService } from '../services/sellerService';
import { marketplaceService } from '../services/marketplaceService';

const EMPTY_FORM = {
  title: '',
  description: '',
  categoryId: '',
  condition: 'GOOD',
  price: '',
  originalPrice: '',
  brand: '',
  model: '',
  location: '',
  stock: 1,
  negotiable: false,
  images: [''],
};

function flattenCategories(nodes, depth = 0) {
  if (!Array.isArray(nodes)) return [];
  return nodes.flatMap((node) => [
    { id: node.id, name: node.name, depth },
    ...flattenCategories(node.children, depth + 1),
  ]);
}

export default function SellerProductFormPage() {
  const { id } = useParams();
  const isNew = !id || id === 'new';
  const navigate = useNavigate();
  const toast = useToast();

  const [profile, setProfile] = useState(null);
  const [product, setProduct] = useState(null);
  const [stats, setStats] = useState(null);
  const [categories, setCategories] = useState([]);
  const [status, setStatus] = useState('loading');
  const [loadError, setLoadError] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [stockValue, setStockValue] = useState('1');
  const [availability, setAvailability] = useState(true);
  const [stockBusy, setStockBusy] = useState(false);
  const [stockError, setStockError] = useState(null);

  const {
    register,
    handleSubmit,
    reset,
    setError,
    setValue,
    watch,
    formState: { errors, isSubmitting, isDirty },
  } = useForm({
    resolver: zodResolver(productSchema),
    defaultValues: EMPTY_FORM,
    mode: 'onTouched',
  });

  const images = watch('images');

  const loadScreen = useCallback(async () => {
    setStatus('loading');
    setLoadError(null);
    try {
      const [profileData, categoryTree] = await Promise.all([
        sellerService.getProfile(),
        marketplaceService.getCategories(),
      ]);
      setProfile(profileData);
      setCategories(flattenCategories(categoryTree));

      if (profileData?.status !== 'APPROVED') {
        setStatus('gated');
        return;
      }

      if (!isNew) {
        const [productData, statsData] = await Promise.all([
          sellerService.getProduct(id),
          sellerService.getProductStats(id).catch(() => null),
        ]);
        setProduct(productData);
        setStats(statsData);
        setStockValue(String(productData.stock));
        setAvailability(Boolean(productData.availability));
      }
      setStatus('ready');
    } catch (error) {
      setLoadError(getApiError(error));
      setStatus('error');
    }
  }, [id, isNew]);

  useEffect(() => {
    loadScreen();
  }, [loadScreen]);

  useEffect(() => {
    if (!product) {
      if (isNew) reset(EMPTY_FORM);
      return;
    }
    reset({
      title: product.title || '',
      description: product.description || '',
      categoryId: product.categoryId || '',
      condition: product.condition || 'GOOD',
      price: String(product.price ?? ''),
      originalPrice: product.originalPrice == null ? '' : String(product.originalPrice),
      brand: product.brand || '',
      model: product.model || '',
      location: product.location || '',
      stock: product.stock ?? 1,
      negotiable: Boolean(product.negotiable),
      images:
        Array.isArray(product.images) && product.images.length > 0
          ? product.images.map((image) => image.url)
          : [''],
    });
    // Only reset when the loaded product changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product, isNew, reset]);

  const categoryOptions = useMemo(
    () => categories.map((category) => ({ ...category, label: `${'— '.repeat(category.depth)}${category.name}` })),
    [categories],
  );

  const imagesError = getFieldErrorMessage(errors.images);

  const buildPayload = (values) => {
    const urls = values.images.map((url) => url.trim()).filter(Boolean);
    return {
      title: values.title.trim(),
      description: values.description.trim(),
      categoryId: values.categoryId,
      condition: values.condition,
      price: Number(values.price),
      originalPrice: values.originalPrice === '' || values.originalPrice == null
        ? null
        : Number(values.originalPrice),
      brand: values.brand?.trim() || null,
      model: values.model?.trim() || null,
      location: values.location.trim(),
      negotiable: Boolean(values.negotiable),
      ...(isNew || urls.length > 0
        ? { images: urls.map((url, index) => ({ url, isPrimary: index === 0, sortOrder: index })) }
        : {}),
    };
  };

  const handleApiFailure = (error) => {
    const apiError = getApiError(error);
    const mapped = applyServerFieldErrors(apiError.fieldErrors, setError, [
      'title',
      'description',
      'categoryId',
      'condition',
      'price',
      'originalPrice',
      'brand',
      'model',
      'location',
      'stock',
      'images',
    ]);
    if (!(apiError.code === 'VALIDATION_ERROR' && mapped > 0)) {
      setActionError(apiError.message || 'This action could not be completed.');
    }
  };

  const onSubmit = handleSubmit(async (values) => {
    setActionError(null);
    setNotice(null);
    const urls = values.images.map((url) => url.trim()).filter(Boolean);
    if (urls.some((url) => !isValidHttpUrl(url))) {
      setError('images', {
        type: 'manual',
        message: 'Every image must be a full URL starting with http:// or https://',
      });
      return;
    }
    const payload = buildPayload(values);
    try {
      if (isNew) {
        const created = await sellerService.createProduct({ ...payload, stock: Number(values.stock) });
        toast.success('Draft product created. Submit it for review when it is ready.');
        navigate(`/seller/products/${created.id}`, { replace: true });
        return;
      }
      const updated = await sellerService.updateProduct(id, payload);
      setProduct(updated);
      setStockValue(String(updated.stock));
      setAvailability(Boolean(updated.availability));
      setNotice(
        updated.status === 'PENDING'
          ? 'Changes saved. Because this listing was live, it now waits for moderation again.'
          : 'Product changes saved.',
      );
      toast.success('Product saved.');
    } catch (error) {
      handleApiFailure(error);
    }
  });

  const handleStockSave = async (event) => {
    event.preventDefault();
    if (stockBusy || !product) return;
    const numericStock = Number(stockValue);
    if (!Number.isInteger(numericStock) || numericStock < 0 || numericStock > 9999) {
      setStockError('Stock must be a whole number between 0 and 9999.');
      return;
    }
    setStockBusy(true);
    setStockError(null);
    try {
      const updated = await sellerService.updateProductStock(product.id, {
        stock: numericStock,
        availability,
      });
      setProduct(updated);
      setStockValue(String(updated.stock));
      setAvailability(Boolean(updated.availability));
      toast.success(
        numericStock === 0
          ? 'Stock saved. The product is marked as sold out.'
          : 'Stock and availability updated.',
      );
    } catch (error) {
      setStockError(getApiError(error).message);
    } finally {
      setStockBusy(false);
    }
  };

  const handleSubmitForReview = async () => {
    if (submitting || !product) return;
    setSubmitting(true);
    setActionError(null);
    setNotice(null);
    try {
      const updated = await sellerService.submitProduct(product.id);
      setProduct(updated);
      setNotice('Product submitted for moderation. It will go live after admin approval.');
      toast.success('Product submitted for review.');
    } catch (error) {
      setActionError(getApiError(error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleArchive = async () => {
    if (archiving || !product) return;
    setArchiving(true);
    try {
      await sellerService.deleteProduct(product.id);
      toast.success('Product archived.');
      navigate('/seller/products', { replace: true });
    } catch (error) {
      setActionError(getApiError(error).message);
      setArchiveOpen(false);
    } finally {
      setArchiving(false);
    }
  };

  if (status === 'loading') return <PageLoader label="Loading product…" />;

  if (status === 'gated') return <SellerApprovalNotice profile={profile} />;

  if (status === 'error') {
    const notFound = loadError?.status === 404;
    return (
      <div>
        <Link
          to="/seller/products"
          className="inline-flex items-center gap-1.5 text-sm font-bold text-brand-700 hover:text-brand-900"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to products
        </Link>
        <Alert
          variant={notFound ? 'info' : 'error'}
          title={notFound ? 'Product not found' : "We couldn't load this product"}
          className="mt-4"
        >
          {notFound
            ? 'This product does not exist or does not belong to your store.'
            : loadError?.message || 'Please try again.'}
          {!notFound ? (
            <div className="mt-3">
              <Button variant="secondary" size="sm" onClick={loadScreen}>
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Try again
              </Button>
            </div>
          ) : null}
        </Alert>
      </div>
    );
  }

  const canSubmitForReview = product && ['DRAFT', 'REJECTED'].includes(product.status);
  const canManageStock = product && product.status !== 'ARCHIVED';
  const readOnly = product && ['SOLD', 'ARCHIVED'].includes(product.status);

  return (
    <div className="space-y-5">
      <Link
        to="/seller/products"
        className="inline-flex items-center gap-1.5 text-sm font-bold text-brand-700 hover:text-brand-900"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        All products
      </Link>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-700">
            {isNew ? 'New listing' : 'Manage listing'}
          </p>
          <h1 className="mt-1 break-words text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            {isNew ? 'Create a product' : product?.title}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600">
            New listings start as drafts. Submit a draft for admin moderation before it can be sold.
          </p>
        </div>
        {product ? (
          <div className="flex flex-wrap items-center gap-2">
            <ProductStatusBadge status={product.status} />
            {product.status === 'APPROVED' ? (
              <Link
                to={`/products/${product.id}`}
                className={buttonClasses({ variant: 'secondary', size: 'sm' })}
              >
                View public page
              </Link>
            ) : null}
          </div>
        ) : null}
      </div>

      {product?.status === 'REJECTED' && product.rejectionReason ? (
        <Alert variant="error" title="This product was rejected">
          <span className="font-semibold">Admin feedback:</span> {product.rejectionReason}
          <p className="mt-1">
            Fix the listing, save your changes, then submit it for review again.
          </p>
        </Alert>
      ) : null}

      {product?.status === 'PENDING' ? (
        <Alert variant="warning" title="Waiting for moderation">
          This listing is not public yet. An admin will approve or reject it. You can still edit the
          details before approval.
        </Alert>
      ) : null}

      {notice ? <Alert variant="success">{notice}</Alert> : null}
      {actionError ? <Alert variant="error">{actionError}</Alert> : null}

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6">
        <h2 className="text-lg font-extrabold tracking-tight text-slate-900">Listing details</h2>
        <p className="mt-1 text-sm leading-relaxed text-slate-600">
          Changes to a live listing send it back to moderation. Stock-only changes stay live.
        </p>

        <form onSubmit={onSubmit} noValidate className="mt-5 space-y-5">
          <div className="grid gap-5 sm:grid-cols-2">
            <FormField
              label="Title"
              htmlFor="productTitle"
              error={errors.title?.message}
              required
              className="sm:col-span-2"
            >
              <Input
                id="productTitle"
                placeholder="e.g. iPhone 13 128GB"
                invalid={Boolean(errors.title)}
                disabled={isSubmitting || readOnly}
                {...register('title')}
              />
            </FormField>

            <FormField
              label="Description"
              htmlFor="productDescription"
              error={errors.description?.message}
              required
              className="sm:col-span-2"
            >
              <textarea
                id="productDescription"
                rows={5}
                placeholder="Describe the item, its condition and what is included."
                aria-invalid={Boolean(errors.description) || undefined}
                disabled={isSubmitting || readOnly}
                className={inputClasses(Boolean(errors.description), 'resize-y')}
                {...register('description')}
              />
            </FormField>

            <FormField label="Category" htmlFor="productCategory" error={errors.categoryId?.message} required>
              <select
                id="productCategory"
                aria-invalid={Boolean(errors.categoryId) || undefined}
                disabled={isSubmitting || readOnly}
                className={inputClasses(Boolean(errors.categoryId))}
                {...register('categoryId')}
              >
                <option value="">Choose a category</option>
                {categoryOptions.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.label}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Condition" htmlFor="productCondition" error={errors.condition?.message} required>
              <select
                id="productCondition"
                aria-invalid={Boolean(errors.condition) || undefined}
                disabled={isSubmitting || readOnly}
                className={inputClasses(Boolean(errors.condition))}
                {...register('condition')}
              >
                {PRODUCT_CONDITIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Price (NPR)" htmlFor="productPrice" error={errors.price?.message} required>
              <Input
                id="productPrice"
                type="number"
                min="1"
                step="1"
                inputMode="numeric"
                invalid={Boolean(errors.price)}
                disabled={isSubmitting || readOnly}
                {...register('price')}
              />
            </FormField>

            <FormField
              label="Original price (NPR)"
              htmlFor="productOriginalPrice"
              error={errors.originalPrice?.message}
              optional
            >
              <Input
                id="productOriginalPrice"
                type="number"
                min="0"
                step="1"
                inputMode="numeric"
                invalid={Boolean(errors.originalPrice)}
                disabled={isSubmitting || readOnly}
                {...register('originalPrice')}
              />
            </FormField>

            <FormField label="Brand" htmlFor="productBrand" error={errors.brand?.message} optional>
              <Input
                id="productBrand"
                disabled={isSubmitting || readOnly}
                invalid={Boolean(errors.brand)}
                {...register('brand')}
              />
            </FormField>

            <FormField label="Model" htmlFor="productModel" error={errors.model?.message} optional>
              <Input
                id="productModel"
                disabled={isSubmitting || readOnly}
                invalid={Boolean(errors.model)}
                {...register('model')}
              />
            </FormField>

            <FormField label="Location" htmlFor="productLocation" error={errors.location?.message} required>
              <Input
                id="productLocation"
                placeholder="e.g. Kathmandu"
                invalid={Boolean(errors.location)}
                disabled={isSubmitting || readOnly}
                {...register('location')}
              />
            </FormField>

            <FormField
              label="Stock"
              htmlFor="productStock"
              error={errors.stock?.message}
              required
              hint="Initial quantity"
            >
              <Input
                id="productStock"
                type="number"
                min="1"
                step="1"
                inputMode="numeric"
                invalid={Boolean(errors.stock)}
                disabled={isSubmitting || readOnly || !isNew}
                {...register('stock')}
              />
            </FormField>
          </div>

          <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-700 focus:ring-brand-500"
              disabled={isSubmitting || readOnly}
              {...register('negotiable')}
            />
            <span className="text-sm text-slate-700">
              <span className="font-semibold">Price is negotiable</span>
              <span className="mt-0.5 block text-xs text-slate-500">
                Customers can see that you accept offers.
              </span>
            </span>
          </label>

          <FormField
            label="Product images"
            htmlFor="productImages"
            error={imagesError}
            required
            hint={`${images?.length || 0}/10`}
          >
            <UrlListField
              id="productImages"
              value={images || ['']}
              onChange={(next) =>
                setValue('images', next, { shouldDirty: true, shouldValidate: true })
              }
              error={imagesError}
              disabled={isSubmitting || readOnly}
              max={10}
              itemLabel="Product image"
              addLabel="Add another image"
              placeholder="https://example.com/product.jpg"
              helpText="Public image links only (http:// or https://). The first image is used as the cover. At least one image is required before submitting for review."
            />
          </FormField>

          <div className="flex flex-col gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs leading-relaxed text-slate-500">
              Prices and stock are controlled by you. Customer payments and platform commission are
              managed by the platform.
            </p>
            <Button
              type="submit"
              loading={isSubmitting}
              loadingText="Saving…"
              disabled={readOnly || (!isNew && !isDirty)}
              className="w-full sm:w-auto"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              {isNew ? 'Create draft' : 'Save changes'}
            </Button>
          </div>
        </form>
      </section>

      {product ? (
        <div className="grid items-start gap-5 lg:grid-cols-2">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6">
            <h2 className="flex items-center gap-2 text-lg font-extrabold tracking-tight text-slate-900">
              <Package className="h-5 w-5 text-brand-700" aria-hidden="true" />
              Stock and availability
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">
              Stock changes keep an approved listing live. A stock of 0 marks the product as sold
              out and hides it from customers.
            </p>
            {!canManageStock ? (
              <Alert variant="info" className="mt-4">
                Archived products cannot be restocked.
              </Alert>
            ) : (
              <form onSubmit={handleStockSave} noValidate className="mt-4 space-y-4">
                {stockError ? <Alert variant="error">{stockError}</Alert> : null}
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField label="Stock quantity" htmlFor="stockQuantity" required>
                    <Input
                      id="stockQuantity"
                      type="number"
                      min="0"
                      max="9999"
                      step="1"
                      inputMode="numeric"
                      value={stockValue}
                      onChange={(event) => setStockValue(event.target.value)}
                      disabled={stockBusy}
                    />
                  </FormField>
                  <label className="flex items-start gap-2.5 self-start rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                    <input
                      type="checkbox"
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-700 focus:ring-brand-500"
                      checked={availability}
                      onChange={(event) => setAvailability(event.target.checked)}
                      disabled={stockBusy || Number(stockValue) === 0}
                    />
                    <span className="text-sm text-slate-700">
                      <span className="font-semibold">Available to buy</span>
                      <span className="mt-0.5 block text-xs text-slate-500">
                        Uncheck to hide from the catalog without deleting.
                      </span>
                    </span>
                  </label>
                </div>
                <Button type="submit" variant="secondary" loading={stockBusy} loadingText="Updating…">
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  Update stock
                </Button>
              </form>
            )}

            <div className="mt-5 border-t border-slate-100 pt-4">
              <h3 className="text-sm font-bold text-slate-900">Moderation</h3>
              {canSubmitForReview ? (
                <>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">
                    Submitting sends this listing to an admin. It needs stock and at least one image.
                  </p>
                  <Button
                    className="mt-3"
                    onClick={handleSubmitForReview}
                    loading={submitting}
                    loadingText="Submitting…"
                  >
                    <Send className="h-4 w-4" aria-hidden="true" />
                    Submit for review
                  </Button>
                </>
              ) : (
                <p className="mt-1 text-xs leading-relaxed text-slate-500">
                  {product.status === 'PENDING'
                    ? 'This product is already waiting for admin review.'
                    : 'Moderation actions are not needed for this product status.'}
                </p>
              )}
            </div>

            {product.status !== 'ARCHIVED' ? (
              <div className="mt-5 border-t border-slate-100 pt-4">
                <Button variant="outlineDanger" size="sm" onClick={() => setArchiveOpen(true)}>
                  <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                  Archive product
                </Button>
              </div>
            ) : null}
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6">
            <h2 className="flex items-center gap-2 text-lg font-extrabold tracking-tight text-slate-900">
              <BarChart3 className="h-5 w-5 text-brand-700" aria-hidden="true" />
              Product performance
            </h2>
            {stats ? (
              <div className="mt-4 grid grid-cols-2 gap-3">
                <SellerStatCard label="Views" value={Number(stats.viewsCount) || 0} tone="sky" />
                <SellerStatCard
                  label="Wishlist saves"
                  value={Number(stats.wishlistCount) || 0}
                  tone="brand"
                />
                <SellerStatCard label="Units sold" value={Number(stats.soldCount) || 0} tone="emerald" />
                <SellerStatCard
                  label="Delivered orders"
                  value={Number(stats.deliveredOrders) || 0}
                  tone="slate"
                />
                <SellerStatCard
                  label="Gross sales"
                  value={formatPrice(stats.grossSales)}
                  className="col-span-2"
                  tone="emerald"
                />
              </div>
            ) : (
              <p className="mt-3 text-sm text-slate-500">Performance data is not available yet.</p>
            )}
            <p className="mt-3 flex items-center gap-1.5 text-xs text-slate-500">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
              Statistics update as customers view and buy this listing.
            </p>
          </section>
        </div>
      ) : null}

      <ConfirmDialog
        open={archiveOpen}
        title="Archive this product?"
        description="The listing will be removed from the public catalog and carts. This cannot be undone from the seller workspace."
        confirmLabel="Archive product"
        onConfirm={handleArchive}
        onClose={() => {
          if (!archiving) setArchiveOpen(false);
        }}
        loading={archiving}
      />
    </div>
  );
}
