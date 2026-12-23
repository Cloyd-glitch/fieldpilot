'use client';

import { useCallback, useState, type FormEvent } from 'react';
import { formatDateTime, t } from '@fieldpilot/shared';
import { AppShell } from '@/components/AppShell';
import { FinanceStatus } from '@/components/FinanceStatus';
import { Button, Card, ErrorBanner, Input, ListSkeleton, useToast } from '@/components/ui';
import { authApi, notificationsApi } from '@/lib/api';
import { useRemoteResource } from '@/lib/useRemoteResource';

export default function RemindersPage() {
  const fetcher = useCallback(async () => ({
    session: await authApi.me(), settings: await notificationsApi.settings(), jobs: await notificationsApi.jobs(),
  }), []);
  const { data, loading, error, retry, refresh } = useRemoteResource(fetcher, t('finance.error'));
  const [chatId, setChatId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const { showToast } = useToast();
  async function save(event: FormEvent) {
    event.preventDefault();
    try {
      await notificationsApi.save(chatId ?? data?.settings.telegramChatId ?? '');
      setNotice(''); setChatId(null); refresh(); showToast(t('finance.saved'));
    } catch (err) { setNotice(err instanceof Error ? err.message : t('finance.error')); }
  }
  return <AppShell session={data?.session ?? null}>
    <h1 className="text-2xl font-bold">{t('finance.notifications')}</h1>
    {loading ? <ListSkeleton rows={2} /> : error ? <ErrorBanner message={error} onRetry={retry} /> : <>
      <Card>
        <form className="flex flex-col gap-4" onSubmit={save}>
          <Input label={t('finance.chatId')} hint={t('finance.chatNote')} required
            value={chatId ?? data?.settings.telegramChatId ?? ''} onChange={(e) => setChatId(e.target.value)} />
          <Button type="submit">{t('finance.saveSettings')}</Button>
        </form>
      </Card>
      <Card>
        <h2 className="text-xl font-semibold">{t('finance.deliveryLog')}</h2>
        {!data?.jobs.length && <p>{t('finance.noJobs')}</p>}
        <ul className="mt-3 grid gap-2">{data?.jobs.map((job) => <li key={job.key} className="break-all text-sm">
          {job.kind} · {formatDateTime(job.dueAt, data.session.business.timezone)}{' '}
          <FinanceStatus status={job.state as 'pending' | 'sending' | 'sent' | 'skipped'} />
        </li>)}</ul>
      </Card>
    </>}
    {notice && <ErrorBanner message={notice} />}
  </AppShell>;
}
