'use client';

import { useCallback, useMemo, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { MapPin, Phone, Plus, Users } from 'lucide-react';
import { t } from '@fieldpilot/shared';
import {
  ApiError,
  authApi,
  customersApi,
  type CustomerRecord,
  type SessionInfo,
} from '@/lib/api';
import { useRemoteResource } from '@/lib/useRemoteResource';
import { AppShell } from '@/components/AppShell';
import {
  Button,
  Card,
  Dialog,
  EmptyState,
  ErrorBanner,
  Input,
  ListSkeleton,
  TableCell,
  TableContainer,
  TableHeaderRow,
  TableRow,
  useToast,
} from '@/components/ui';

interface CustomersBundle {
  session: SessionInfo;
  customers: CustomerRecord[];
}

export default function CustomersPage() {
  const router = useRouter();
  const { showToast } = useToast();

  const fetchCustomers = useCallback(async (): Promise<CustomersBundle> => {
    const [session, customers] = await Promise.all([authApi.me(), customersApi.list()]);
    return { session, customers };
  }, []);

  const { data, setData, loading, error, retry } = useRemoteResource(
    fetchCustomers,
    t('customers.error.load'),
  );

  const session = data?.session ?? null;
  const customers = useMemo(() => data?.customers ?? [], [data?.customers]);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  async function handleAddCustomer(e: FormEvent) {
    e.preventDefault();
    if (savingRef.current) return;

    const trimmedName = name.trim();
    if (!trimmedName) {
      setFormError(t('customers.error.nameRequired'));
      return;
    }

    savingRef.current = true;
    setSaving(true);
    setFormError(null);

    try {
      const created = await customersApi.create({
        name: trimmedName,
        ...(phone.trim() ? { phone: phone.trim() } : {}),
        ...(address.trim() ? { address: address.trim() } : {}),
      });
      setData((prev) =>
        prev
          ? {
              ...prev,
              customers: [...prev.customers, created].sort((a, b) =>
                a.name.localeCompare(b.name),
              ),
            }
          : prev,
      );
      showToast(t('customers.toast.added', { name: created.name }));
      setName('');
      setPhone('');
      setAddress('');
      setDialogOpen(false);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.replace('/login');
        return;
      }
      setFormError(err instanceof ApiError ? err.message : t('customers.error.save'));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  return (
    <AppShell session={session}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[var(--fp-ink)]">
            {t('customers.title')}
          </h1>
          <p className="mt-1 text-sm text-[var(--fp-ink-muted)]">
            {t('customers.subtitle')} · {t('customers.count', { count: customers.length })}
          </p>
        </div>

        {!loading && !error && customers.length > 0 && (
          <Button
            variant="primary"
            onClick={() => {
              setFormError(null);
              setDialogOpen(true);
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{t('customers.action.new')}</span>
          </Button>
        )}
      </div>

      {loading ? (
        <ListSkeleton rows={3} />
      ) : error ? (
        <ErrorBanner message={error} onRetry={retry} />
      ) : customers.length === 0 ? (
        <EmptyState
          icon={Users}
          title={t('customers.empty.title')}
          body={t('customers.empty.body')}
          action={
            <Button variant="primary" onClick={() => setDialogOpen(true)}>
              {t('customers.action.new')}
            </Button>
          }
        />
      ) : (
        <>
          <div className="flex flex-col gap-3 md:hidden">
            {customers.map((c) => (
              <Card key={c.id} className="flex flex-col gap-2">
                <h2 className="text-base font-semibold text-[var(--fp-ink)]">{c.name}</h2>
                {c.phone && (
                  <p className="flex items-center gap-1.5 text-sm text-[var(--fp-ink-muted)] tabular-nums">
                    <Phone className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{c.phone}</span>
                  </p>
                )}
                {c.address && (
                  <p className="flex items-start gap-1.5 text-sm text-[var(--fp-ink-muted)]">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{c.address}</span>
                  </p>
                )}
              </Card>
            ))}
          </div>

          <div className="hidden md:block">
            <TableContainer caption={t('customers.title')}>
              <thead>
                <TableHeaderRow>
                  <TableCell header>{t('customers.table.name')}</TableCell>
                  <TableCell header>{t('customers.table.phone')}</TableCell>
                  <TableCell header>{t('customers.table.address')}</TableCell>
                </TableHeaderRow>
              </thead>
              <tbody>
                {customers.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="font-semibold">{c.name}</TableCell>
                    <TableCell>{c.phone ?? t('common.notProvided')}</TableCell>
                    <TableCell>{c.address ?? t('common.notProvided')}</TableCell>
                  </TableRow>
                ))}
              </tbody>
            </TableContainer>
          </div>
        </>
      )}

      <Dialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title={t('customers.dialog.title')}
        description={t('customers.dialog.subtitle')}
      >
        <form onSubmit={handleAddCustomer} className="flex flex-col gap-4" noValidate>
          {formError && <ErrorBanner message={formError} />}

          <Input
            label={t('customers.field.name')}
            placeholder={t('customers.field.namePlaceholder')}
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
          <Input
            label={t('customers.field.phone')}
            placeholder={t('customers.field.phonePlaceholder')}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
          <Input
            label={t('customers.field.address')}
            placeholder={t('customers.field.addressPlaceholder')}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setDialogOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" variant="primary" loading={saving}>
              {saving ? t('customers.action.saving') : t('customers.action.add')}
            </Button>
          </div>
        </form>
      </Dialog>
    </AppShell>
  );
}
