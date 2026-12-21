'use client';

import { useCallback, useState, type FormEvent } from 'react';
import { t } from '@fieldpilot/shared';
import { authApi, brandingApi } from '@/lib/api';
import { useRemoteResource } from '@/lib/useRemoteResource';
import { AppShell } from '@/components/AppShell';
import { Button, Card, ErrorBanner, Input, ListSkeleton, useToast } from '@/components/ui';

export default function BrandingPage() {
  const fetcher = useCallback(async () => ({
    session: await authApi.me(),
    branding: await brandingApi.get(),
  }), []);
  const { data, setData, loading, error, retry } = useRemoteResource(fetcher, t('live.error'));
  const { showToast } = useToast();
  const [logo, setLogo] = useState<string | null>(null);
  const [color, setColor] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (busy || !data) return;
    const next = { logoUrl: (logo ?? data.branding.logoUrl ?? '').trim() || null,
      color: (color ?? data.branding.color ?? '').trim() || null };
    setBusy(true);
    try {
      await brandingApi.save(next);
      setData({ ...data, branding: next });
      setLogo(null); setColor(null);
      showToast(t('live.brandingSaved'));
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('live.error'), 'danger');
    } finally { setBusy(false); }
  }

  return <AppShell session={data?.session ?? null}>
    {loading ? <ListSkeleton rows={2} /> : error ? <ErrorBanner message={error} onRetry={retry} /> :
      data && <Card className="max-w-xl">
        <h1 className="text-xl font-bold">{t('live.branding')}</h1>
        <p className="my-3 text-sm">{t('live.brandingNote')}</p>
        <form className="flex flex-col gap-4" onSubmit={save}>
          <Input label={t('live.logo')} type="url" value={logo ?? data.branding.logoUrl ?? ''}
            onChange={(event) => setLogo(event.target.value)} />
          <Input label={t('live.color')} placeholder="#0B5D66" value={color ?? data.branding.color ?? ''}
            pattern="^#[0-9a-fA-F]{6}$|^$" onChange={(event) => setColor(event.target.value)} />
          <Button type="submit" variant="primary" loading={busy}>{t('live.save')}</Button>
        </form>
      </Card>}
  </AppShell>;
}
