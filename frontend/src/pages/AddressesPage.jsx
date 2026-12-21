import { useCallback, useEffect, useState } from 'react';
import { MapPin, Plus, RefreshCw } from 'lucide-react';
import AddressCard from '../components/customer/AddressCard';
import AddressFormModal from '../components/customer/AddressFormModal';
import Alert from '../components/ui/Alert';
import Button from '../components/ui/Button';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import EmptyState from '../components/ui/EmptyState';
import { Skeleton } from '../components/ui/Loading';
import { useToast } from '../components/ui/ToastProvider';
import { getApiError } from '../lib/errors';
import { customerService } from '../services/customerService';

function AddressesSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading addresses"
      className="grid gap-4 md:grid-cols-2"
    >
      {Array.from({ length: 2 }).map((_, index) => (
        <div key={index} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
          <div className="flex items-center gap-3">
            <Skeleton className="h-9 w-9 rounded-xl" />
            <Skeleton className="h-4 w-28" />
          </div>
          <div className="mt-4 space-y-2">
            <Skeleton className="h-3.5 w-40" />
            <Skeleton className="h-3 w-28" />
            <Skeleton className="h-3 w-52" />
          </div>
        </div>
      ))}
      <span className="sr-only">Loading delivery addresses…</span>
    </div>
  );
}

export default function AddressesPage() {
  const toast = useToast();
  const [addresses, setAddresses] = useState([]);
  const [status, setStatus] = useState('loading');
  const [loadError, setLoadError] = useState(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingAddress, setEditingAddress] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const fetchAddresses = useCallback(async () => {
    setStatus('loading');
    setLoadError(null);
    try {
      const list = await customerService.getAddresses();
      setAddresses(Array.isArray(list) ? list : []);
      setStatus('ready');
    } catch (error) {
      setLoadError(getApiError(error));
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    fetchAddresses();
  }, [fetchAddresses]);

  const openCreate = () => {
    setEditingAddress(null);
    setFormOpen(true);
  };

  const openEdit = (address) => {
    setEditingAddress(address);
    setFormOpen(true);
  };

  const handleSaved = async (saved, { editing }) => {
    setFormOpen(false);
    setEditingAddress(null);
    toast.success(editing ? 'Delivery address updated.' : 'Delivery address added.');
    await fetchAddresses();
  };

  const handleSetDefault = async (address) => {
    if (busyId) return;
    setBusyId(`default-${address.id}`);
    try {
      await customerService.updateAddress(address.id, { isDefault: true });
      toast.success('Default delivery address updated.');
      await fetchAddresses();
    } catch (error) {
      toast.error(getApiError(error).message);
    } finally {
      setBusyId(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      const wasDefault = deleteTarget.isDefault;
      await customerService.deleteAddress(deleteTarget.id);
      setDeleteTarget(null);
      toast.success(
        wasDefault
          ? 'Address deleted. Another address is now your default.'
          : 'Address deleted.',
      );
      await fetchAddresses();
    } catch (error) {
      toast.error(getApiError(error).message);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-700">Delivery</p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Delivery addresses
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600">
            Save the places you want orders delivered to. One address is your default and is
            preselected at checkout.
          </p>
        </div>
        <Button onClick={openCreate} className="shrink-0 self-start sm:self-auto">
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add address
        </Button>
      </div>

      <div className="mt-6">
        {status === 'loading' ? <AddressesSkeleton /> : null}

        {status === 'error' ? (
          <Alert variant="error" title="We couldn't load your addresses">
            {loadError?.message || 'Please try again.'}
            <div className="mt-3">
              <Button variant="secondary" size="sm" onClick={fetchAddresses}>
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Try again
              </Button>
            </div>
          </Alert>
        ) : null}

        {status === 'ready' && addresses.length === 0 ? (
          <EmptyState
            icon={MapPin}
            title="No delivery addresses yet"
            description="Add an address so your orders know where to go. The first address becomes your default."
            action={
              <Button onClick={openCreate}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add your first address
              </Button>
            }
          />
        ) : null}

        {status === 'ready' && addresses.length > 0 ? (
          <div className="grid gap-4 md:grid-cols-2">
            {addresses.map((address) => (
              <AddressCard
                key={address.id}
                address={address}
                onEdit={openEdit}
                onDelete={setDeleteTarget}
                onSetDefault={handleSetDefault}
                busy={busyId}
              />
            ))}
          </div>
        ) : null}
      </div>

      <AddressFormModal
        open={formOpen}
        address={editingAddress}
        onClose={() => {
          setFormOpen(false);
          setEditingAddress(null);
        }}
        onSaved={handleSaved}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete this address?"
        description={
          deleteTarget?.isDefault
            ? 'This is your default address. After deleting it, another saved address becomes your default automatically.'
            : 'This address will be removed from your account. Orders already placed keep their delivery details.'
        }
        confirmLabel="Delete address"
        onConfirm={confirmDelete}
        onClose={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        loading={deleting}
      />
    </div>
  );
}
