'use client';

import { useCallback } from 'react';
import { useParams } from 'next/navigation';
import { FinanceLine, formatCentavos } from '@fieldpilot/shared';
import { authApi, financeApi } from '@/lib/api';
import { useRemoteResource } from '@/lib/useRemoteResource';
import { Button, Card, ErrorBanner, ListSkeleton } from '@/components/ui';

declare global {
  interface Window { fieldpilotDesktop?: { saveReceipt(): Promise<boolean> } }
}

export default function ReceiptPage() {
  const { id } = useParams<{ id: string }>();
  const fetcher = useCallback(async () => ({
    session: await authApi.me(), document: (await financeApi.list()).find((row) => row.id === id),
  }), [id]);
  const { data, loading, error, retry } = useRemoteResource(fetcher, 'Could not load the receipt.');
  const doc = data?.document;
  let lines: ReturnType<typeof FinanceLine.parse>[] = [];
  try {
    const raw: unknown = JSON.parse(doc?.lines ?? '[]');
    if (Array.isArray(raw)) lines = raw.map((line: unknown) => FinanceLine.parse(line));
  } catch { lines = []; }
  if (loading) return <ListSkeleton rows={2} />;
  if (error) return <ErrorBanner message={error} onRetry={retry} />;
  if (!doc || doc.kind !== 'invoice' || doc.status !== 'paid') return <p>Paid invoice not found.</p>;
  return <main className="mx-auto max-w-xl p-6">
    <Card>
      <h1 className="text-2xl font-bold">Receipt · {data?.session.business.name}</h1>
      <p className="break-all font-mono text-sm">{doc.id}</p>
      <ul className="my-4 grid gap-2">{lines.map((line, index) => <li key={index}>
        {line.description} · {line.quantity} × {formatCentavos(line.unitCentavos)}
      </li>)}</ul>
      <p>Discount · {doc.discountBps / 100}%</p>
      <p className="my-3 text-xl font-semibold">Total paid · {formatCentavos(doc.totalCentavos)}</p>
      <div className="print:hidden"><Button onClick={() => {
        if (window.fieldpilotDesktop) void window.fieldpilotDesktop.saveReceipt();
        else window.print();
      }}>Save receipt as PDF</Button></div>
    </Card>
  </main>;
}
