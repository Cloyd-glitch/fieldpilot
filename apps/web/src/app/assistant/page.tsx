'use client';

import { useCallback, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Sparkles } from 'lucide-react';
import {
  formatCentavos, formatDateKey, formatDateTime, t, zonedWallTimeToIso,
  type BookingDraft, type ServiceType,
} from '@fieldpilot/shared';
import { AppShell } from '@/components/AppShell';
import { Button, Card, ErrorBanner, Input, ListSkeleton, Select, useToast } from '@/components/ui';
import { aiApi, ApiError, authApi, bookingsApi, customersApi, pricesApi } from '@/lib/api';
import { useRemoteResource } from '@/lib/useRemoteResource';

function localClock(iso: string, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(iso));
  return `${parts.find((part) => part.type === 'hour')?.value}:${parts.find((part) => part.type === 'minute')?.value}`;
}

export default function AssistantPage() {
  const router = useRouter();
  const { showToast } = useToast();
  const fetcher = useCallback(async () => ({
    session: await authApi.me(), customers: await customersApi.list(), prices: await pricesApi.list(),
  }), []);
  const { data, loading, error, retry, refresh } = useRemoteResource(fetcher, t('ai.error'));
  const timezone = data?.session.business.timezone ?? 'Asia/Manila';
  const [message, setMessage] = useState('');
  const [draft, setDraft] = useState<BookingDraft | null>(null);
  const [editing, setEditing] = useState(false);
  const [service, setService] = useState<ServiceType | ''>('');
  const [units, setUnits] = useState('');
  const [address, setAddress] = useState('');
  const [date, setDate] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [customer, setCustomer] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const price = data?.prices.find((item) => item.serviceType === service);
  const countForEstimate = Number(units);
  const estimate = price && Number.isInteger(countForEstimate) && countForEstimate >= 1 && countForEstimate <= 20
    ? formatCentavos(price.priceCentavos * countForEstimate) : null;

  async function extract(event: FormEvent) {
    event.preventDefault();
    if (inFlight.current || !message.trim()) return;
    inFlight.current = true; setBusy(true); setNotice(null); setDraft(null);
    try {
      const result = await aiApi.extract(message);
      setDraft(result);
      setService(result.serviceType ?? '');
      setUnits(result.units?.toString() ?? '');
      setAddress(result.address ?? '');
      setDate(result.preferredStart ? formatDateKey(result.preferredStart, timezone) : '');
      setStart(result.preferredStart ? localClock(result.preferredStart, timezone) : '');
      setEnd(''); setCustomer(''); setEditing(false);
    } catch (err) {
      setNotice(err instanceof ApiError && err.status === 429 ? t('ai.limit') : t('ai.error'));
    } finally { inFlight.current = false; setBusy(false); }
  }

  async function approve(event: FormEvent) {
    event.preventDefault();
    if (inFlight.current || draft?.intent !== 'new_booking') return;
    const count = Number(units);
    if (!customer || !service || !Number.isInteger(count) || count < 1 || count > 20 ||
      !address.trim() || !date || !start || !end) { setNotice(t('ai.complete')); return; }
    const startsAt = zonedWallTimeToIso(date, start, timezone);
    const endsAt = zonedWallTimeToIso(date, end, timezone);
    if (Date.parse(endsAt) <= Date.parse(startsAt)) { setNotice(t('bookings.error.timeOrder')); return; }
    inFlight.current = true; setBusy(true); setNotice(null);
    try {
      await bookingsApi.create({ customerId: customer, startsAt, endsAt,
        serviceType: service, units: count, serviceAddress: address.trim() });
      showToast(t('bookings.toast.created'));
      router.push('/bookings');
    } catch (err) {
      setNotice(err instanceof ApiError ? err.message : t('bookings.error.save'));
    } finally { inFlight.current = false; setBusy(false); }
  }

  return <AppShell session={data?.session ?? null}>
    <div>
      <h1 className="flex items-center gap-2 text-2xl font-bold"><Sparkles aria-hidden="true" />{t('ai.title')}</h1>
      <p className="mt-1 text-sm text-[var(--fp-ink-muted)]">{t('ai.note')}</p>
    </div>
    {loading ? <ListSkeleton rows={3} /> : error ? <ErrorBanner message={error} onRetry={retry} /> :
      <div className="grid items-start gap-4 md:grid-cols-2">
        <Card>
          <form className="flex flex-col gap-4" onSubmit={extract}>
            <label htmlFor="customer-message" className="text-sm font-semibold">{t('ai.message')}</label>
            <textarea id="customer-message" className="min-h-36 rounded-[12px] border border-[var(--fp-line-control)] bg-[var(--fp-surface)] p-3"
              maxLength={2000} required disabled={busy} value={message} onChange={(event) => {
                setMessage(event.target.value); setDraft(null); setNotice(null);
              }} />
            <Button type="submit" variant={draft ? 'secondary' : 'primary'} loading={busy}>{t('ai.extract')}</Button>
          </form>
        </Card>
        {draft && <Card className="flex flex-col gap-4">
          <h2 className="text-xl font-bold text-[var(--fp-ai-accent)]">{t('ai.draft')}</h2>
          <p><strong>{t('ai.intent')}</strong> · {t(`ai.${draft.intent}`)}</p>
          {draft.intent !== 'new_booking' ? <p>{t('ai.noCreate')}</p> :
            <form className="flex flex-col gap-4" onSubmit={approve}>
              {editing ? <>
                <Select label={t('ai.service')} value={service} onChange={(event) => setService(event.target.value as ServiceType | '')}>
                  <option value="">{t('ai.choose')}</option>
                  {(['cleaning', 'repair', 'installation'] as const).map((value) =>
                    <option key={value} value={value}>{t(`ai.${value}`)}</option>)}
                </Select>
                <Input label={t('ai.units')} type="number" min={1} max={20} value={units}
                  onChange={(event) => setUnits(event.target.value)} />
                <Input label={t('ai.address')} value={address} maxLength={300}
                  onChange={(event) => setAddress(event.target.value)} />
                <Input label={t('bookings.field.date')} type="date" value={date}
                  onChange={(event) => setDate(event.target.value)} hint={t('common.timezoneNote', { timezone })} />
                <Input label={t('bookings.field.startClock')} type="time" value={start}
                  onChange={(event) => setStart(event.target.value)} />
              </> : <dl className="grid gap-2 text-sm">
                {[
                  [t('ai.service'), service ? t(`ai.${service}`) : null],
                  [t('ai.units'), units],
                  [t('ai.address'), address],
                  [t('bookings.field.startClock'), date && start ? formatDateTime(zonedWallTimeToIso(date, start, timezone), timezone) : null],
                ].map(([label, value]) => <div key={label} className="flex flex-wrap gap-2">
                  <dt className="font-semibold">{label}</dt>
                  <dd>{value || <span className="font-semibold text-[var(--fp-warning)]">{t('ai.missing')}</span>}</dd>
                </div>)}
              </dl>}
              {estimate && <p className="text-sm font-semibold">{t('ai.estimate')} · {estimate}</p>}
              <Select label={t('bookings.field.customer')} value={customer} onChange={(event) => setCustomer(event.target.value)}>
                <option value="">{t('bookings.field.customerPlaceholder')}</option>
                {data?.customers.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </Select>
              {!data?.customers.length && <p>
                <Link className="underline" href="/customers" target="_blank">{t('bookings.new.addCustomerCta')}</Link>{' · '}
                <button type="button" className="underline" onClick={refresh}>{t('live.retry')}</button>
              </p>}
              <Input label={t('bookings.field.endClock')} type="time" value={end}
                onChange={(event) => setEnd(event.target.value)} />
              <div className="flex flex-wrap gap-2">
                <Button type="submit" variant="primary" loading={busy}>{t('ai.approve')}</Button>
                <Button type="button" variant="secondary" onClick={() => setEditing(!editing)}>{t(editing ? 'ai.doneEditing' : 'ai.edit')}</Button>
              </div>
            </form>}
          <Button type="button" variant="ghost" onClick={() => { setDraft(null); setNotice(null); }}>{t('ai.discard')}</Button>
        </Card>}
      </div>}
    {notice && <ErrorBanner message={notice} />}
    <Link className="w-fit underline" href="/bookings/new">{t('ai.manual')}</Link>
  </AppShell>;
}
