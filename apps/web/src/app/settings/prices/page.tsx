'use client';

import { useCallback, useState, type FormEvent } from 'react';
import { parsePesoAmount, t, type ServiceType } from '@fieldpilot/shared';
import { AppShell } from '@/components/AppShell';
import { Button, Card, ErrorBanner, Input, ListSkeleton, useToast } from '@/components/ui';
import { authApi, pricesApi } from '@/lib/api';
import { useRemoteResource } from '@/lib/useRemoteResource';

const services = ['cleaning', 'repair', 'installation'] as const;

export default function PricesPage() {
  const fetcher = useCallback(async () => ({
    session: await authApi.me(), prices: await pricesApi.list(),
  }), []);
  const { data, loading, error, retry, refresh } = useRemoteResource(fetcher, t('ai.priceError'));
  const [edits, setEdits] = useState<Partial<Record<ServiceType, string>>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { showToast } = useToast();

  async function save(event: FormEvent) {
    event.preventDefault();
    if (busy || !data) return;
    const prices: { serviceType: ServiceType; priceCentavos: number }[] = [];
    for (const serviceType of services) {
      const value = edits[serviceType];
      if (value === undefined || !value.trim()) continue;
      const amount = parsePesoAmount(value);
      if (amount === null) { setNotice(t('ai.priceError')); return; }
      prices.push({ serviceType, priceCentavos: amount });
    }
    if (!prices.length) return;
    setBusy(true); setNotice(null);
    try {
      await pricesApi.save(prices);
      setEdits({}); refresh(); showToast(t('ai.pricesSaved'));
    } catch (err) {
      setNotice(err instanceof Error ? err.message : t('ai.priceError'));
    } finally { setBusy(false); }
  }

  return <AppShell session={data?.session ?? null}>
    {loading ? <ListSkeleton rows={3} /> : error ? <ErrorBanner message={error} onRetry={retry} /> :
      <Card className="max-w-xl">
        <h1 className="text-xl font-bold">{t('ai.prices')}</h1>
        <p className="my-3 text-sm">{t('ai.pricesNote')}</p>
        <form className="flex flex-col gap-4" onSubmit={save}>
          {services.map((service) => {
            const current = data?.prices.find((price) => price.serviceType === service);
            const value = edits[service] ?? (current ? (current.priceCentavos / 100).toFixed(2) : '');
            return <Input key={service} label={`${t(`ai.${service}`)} · ${t('ai.price')}`}
              inputMode="decimal" value={value} placeholder="0.00"
              onChange={(event) => setEdits({ ...edits, [service]: event.target.value })} />;
          })}
          {notice && <ErrorBanner message={notice} />}
          <Button type="submit" variant="primary" loading={busy}>{t('ai.savePrices')}</Button>
        </form>
      </Card>}
  </AppShell>;
}
