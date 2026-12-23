'use client';

import { useCallback, useState, type FormEvent } from 'react';
import { AppShell } from '@/components/AppShell';
import { Button, Card, ErrorBanner, Input, ListSkeleton } from '@/components/ui';
import { authApi, developerApi } from '@/lib/api';
import { useRemoteResource } from '@/lib/useRemoteResource';

export default function DeveloperPage() {
  const fetcher = useCallback(async () => ({ session: await authApi.me(), keys: await developerApi.keys() }), []);
  const { data, loading, error, retry, refresh } = useRemoteResource(fetcher, 'Could not load developer settings.');
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [secret, setSecret] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  async function action(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true); setNotice(''); setSecret('');
    try { await work(); refresh(); } catch (err) { setNotice(err instanceof Error ? err.message : 'Request failed.'); }
    finally { setBusy(false); }
  }
  function create(event: FormEvent) {
    event.preventDefault();
    void action(async () => { setSecret((await developerApi.create(name)).key); setName(''); });
  }
  return <AppShell session={data?.session ?? null}>
    <h1 className="text-2xl font-bold">Developer console</h1>
    {loading ? <ListSkeleton rows={2} /> : error ? <ErrorBanner message={error} onRetry={retry} /> : <>
      <Card className="flex flex-col gap-4">
        <h2 className="text-xl font-semibold">API keys</h2>
        <form onSubmit={create} className="flex flex-col gap-3">
          <Input label="Key name" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
          <Button type="submit" loading={busy}>Create key</Button>
        </form>
        <ul className="grid gap-2">{data?.keys.map((key) => <li key={key.id} className="flex items-center justify-between gap-2">
          <span>{key.name} · {key.revokedAt ? 'Revoked' : 'Active'}</span>
          {!key.revokedAt && <Button variant="secondary" onClick={() => void action(async () => { await developerApi.revoke(key.id); })}>Revoke</Button>}
        </li>)}</ul>
      </Card>
      <Card className="flex flex-col gap-4">
        <h2 className="text-xl font-semibold">Outgoing webhook</h2>
        <form className="flex flex-col gap-3" onSubmit={(event) => {
          event.preventDefault(); void action(async () => { setSecret((await developerApi.webhook(url)).secret); });
        }}>
          <Input label="HTTPS receiver URL" type="url" required value={url} onChange={(e) => setUrl(e.target.value)} />
          <Button type="submit" loading={busy}>Save receiver and rotate secret</Button>
        </form>
      </Card>
    </>}
    {secret && <Card className="flex flex-col gap-2">
      <p>Copy this secret now. It is shown once.</p>
      <code className="break-all font-mono">{secret}</code>
      <Button variant="secondary" onClick={() => void navigator.clipboard.writeText(secret)}>Copy secret</Button>
      <Button variant="ghost" onClick={() => setSecret('')}>Dismiss</Button>
    </Card>}
    <Card><h2 className="font-semibold">Booking payload</h2>
      <pre className="overflow-auto text-sm">{'{\n  "customerId": "CUSTOMER_UUID",\n  "startsAt": "2029-01-05T01:00:00Z",\n  "endsAt": "2029-01-05T02:00:00Z"\n}'}</pre>
      <Button variant="secondary" onClick={() => void navigator.clipboard.writeText(JSON.stringify({
        customerId: 'CUSTOMER_UUID', startsAt: '2029-01-05T01:00:00Z', endsAt: '2029-01-05T02:00:00Z',
      }, null, 2))}>Copy payload</Button>
    </Card>
    {notice && <ErrorBanner message={notice} />}
  </AppShell>;
}
