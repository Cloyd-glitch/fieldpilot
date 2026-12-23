'use client';

import { useCallback, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { FinanceLine, financeTotal, formatCentavos, parsePesoAmount, t } from '@fieldpilot/shared';
import { AppShell } from '@/components/AppShell';
import { FinanceStatus } from '@/components/FinanceStatus';
import { Button, Card, ErrorBanner, Input, ListSkeleton, Select, useToast } from '@/components/ui';
import { authApi, customersApi, financeApi } from '@/lib/api';
import { useRemoteResource } from '@/lib/useRemoteResource';

const blankLine = () => ({ description: '', quantity: '1', price: '' });
function readLines(value: string) {
  try {
    const raw: unknown = JSON.parse(value);
    if (!Array.isArray(raw)) return [];
    return raw.flatMap((item: unknown) => {
      const parsed = FinanceLine.safeParse(item);
      return parsed.success ? [parsed.data] : [];
    });
  } catch { return []; }
}

export default function FinancePage() {
  const fetcher = useCallback(async () => ({
    session: await authApi.me(), customers: await customersApi.list(), documents: await financeApi.list(),
  }), []);
  const { data, loading, error, retry, refresh } = useRemoteResource(fetcher, t('finance.error'));
  const { showToast } = useToast();
  const [kind, setKind] = useState<'quote' | 'invoice'>('quote');
  const [customer, setCustomer] = useState('');
  const [lines, setLines] = useState([blankLine()]);
  const [discount, setDiscount] = useState('0');
  const [due, setDue] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  function changeLine(index: number, patch: Partial<ReturnType<typeof blankLine>>) {
    setLines((previous) => previous.map((line, i) => i === index ? { ...line, ...patch } : line));
  }
  async function create(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const discountBps = parsePesoAmount(discount);
    const parsed = lines.map((line) => ({
      description: line.description.trim(), quantity: Number(line.quantity), unitCentavos: parsePesoAmount(line.price),
    }));
    if (!customer || discountBps === null || discountBps > 10000 ||
        parsed.some((line) => line.unitCentavos === null || !line.description)) {
      setNotice(t('finance.invalid')); return;
    }
    const validLines = parsed.map((line) => ({ ...line, unitCentavos: line.unitCentavos! }));
    try { financeTotal(validLines, discountBps); }
    catch { setNotice(t('finance.invalid')); return; }
    setBusy(true); setNotice('');
    try {
      await financeApi.create({ kind, customerId: customer, lines: validLines, discountBps, dueDate: due || null });
      setLines([blankLine()]); setDiscount('0'); setDue(''); refresh(); showToast(t('finance.saved'));
    } catch (err) { setNotice(err instanceof Error ? err.message : t('finance.error')); }
    finally { setBusy(false); }
  }
  async function action(id: string, status: 'sent' | 'void' | 'paid' | 'payment') {
    if (busy) return;
    setBusy(true); setNotice('');
    try {
      if (status === 'payment') {
        const result = await financeApi.testPayment(id);
        setNotice(result.paymentIntentId);
      } else await financeApi.transition(id, status);
      refresh(); showToast(t('finance.saved'));
    } catch (err) { setNotice(err instanceof Error ? err.message : t('finance.error')); }
    finally { setBusy(false); }
  }

  return <AppShell session={data?.session ?? null}>
    <h1 className="text-2xl font-bold">{t('finance.title')}</h1>
    {loading ? <ListSkeleton rows={3} /> : error ? <ErrorBanner message={error} onRetry={retry} /> : <>
      <Card>
        <form className="flex flex-col gap-4" onSubmit={create}>
          <h2 className="text-xl font-semibold">{t('finance.new')}</h2>
          <Select label={t('finance.kind')} value={kind} onChange={(e) => setKind(e.target.value as 'quote' | 'invoice')}>
            <option value="quote">{t('finance.quote')}</option><option value="invoice">{t('finance.invoice')}</option>
          </Select>
          <Select label={t('bookings.field.customer')} value={customer} required onChange={(e) => setCustomer(e.target.value)}>
            <option value="">{t('bookings.field.customerPlaceholder')}</option>
            {data?.customers.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </Select>
          {lines.map((line, index) => <fieldset key={index} className="grid gap-3 rounded-[12px] border border-[var(--fp-line)] p-3 sm:grid-cols-3">
            <legend className="px-1 text-sm">{index + 1}</legend>
            <Input label={t('finance.description')} value={line.description} required maxLength={160} onChange={(e) => changeLine(index, { description: e.target.value })} />
            <Input label={t('finance.quantity')} type="number" min={1} max={1000} required value={line.quantity} onChange={(e) => changeLine(index, { quantity: e.target.value })} />
            <Input label={t('finance.unit')} inputMode="decimal" required value={line.price} onChange={(e) => changeLine(index, { price: e.target.value })} />
          </fieldset>)}
          <Button variant="secondary" className="self-start" disabled={lines.length >= 100} onClick={() => setLines([...lines, blankLine()])}>{t('finance.addLine')}</Button>
          <Input label={t('finance.discount')} inputMode="decimal" value={discount} onChange={(e) => setDiscount(e.target.value)} />
          <Input label={t('finance.due')} type="date" value={due} onChange={(e) => setDue(e.target.value)} />
          <Button type="submit" variant="primary" loading={busy}>{t('finance.create')}</Button>
        </form>
      </Card>
      <div className="flex flex-wrap gap-4">
        <a className="underline" href="/api/exports/calendar.ics">{t('finance.calendar')}</a>
        <a className="underline" href="/api/exports/accounting.csv">{t('finance.csv')}</a>
      </div>
      {!data?.documents.length && <p>{t('finance.empty')}</p>}
      {data?.documents.map((doc) => <Card key={doc.id} className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">{t(doc.kind === 'quote' ? 'finance.quote' : 'finance.invoice')} · {data.customers.find((c) => c.id === doc.customerId)?.name}</h2>
        <p className="font-mono text-xs">{doc.id}</p>
        <FinanceStatus status={doc.status} />
        <ul className="grid gap-1 text-sm">
          {readLines(doc.lines).map((line, index) => <li key={index} className="flex flex-wrap justify-between gap-2">
            <span>{line.description} · {line.quantity}</span>
            <span className="tabular-nums">{formatCentavos(line.unitCentavos * line.quantity)}</span>
          </li>)}
        </ul>
        <p className="text-sm">{t('finance.discount')} · {doc.discountBps / 100}%</p>
        {doc.dueDate && <p className="text-sm">{t('finance.due')} · {doc.dueDate}</p>}
        <p className="font-semibold tabular-nums">{t('finance.total')} · {formatCentavos(doc.totalCentavos)}</p>
        <div className="flex flex-wrap gap-2">
          {doc.kind === 'invoice' && doc.status === 'paid' &&
            <Link className="underline" href={'/finance/receipt/' + doc.id}>View receipt</Link>}
          {doc.status === 'draft' && <Button variant="secondary" onClick={() => void action(doc.id, 'sent')}>{t('finance.sent')}</Button>}
          {doc.status === 'sent' && doc.kind === 'invoice' && <Button variant="secondary" onClick={() => void action(doc.id, doc.totalCentavos ? 'payment' : 'paid')}>
            {t(doc.totalCentavos ? 'finance.payment' : 'finance.paid')}</Button>}
          {['draft', 'sent'].includes(doc.status) && <Button variant="secondary" onClick={() => void action(doc.id, 'void')}>{t('finance.void')}</Button>}
        </div>
      </Card>)}
    </>}
    {notice && <p role="status" className="break-all">{notice}</p>}
  </AppShell>;
}
