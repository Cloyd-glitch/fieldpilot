'use client';

import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { MapPin, Radio } from 'lucide-react';
import { contrastRatio, ensureContrast, formatDateTime, t, type BookingStatus } from '@fieldpilot/shared';
import { Card, StatusChip, Stepper } from '@/components/ui';
import { liveApiUrl } from '@/lib/live';

interface TrackingData {
  businessName: string;
  timezone: string;
  logoUrl: string | null;
  color: string | null;
  status: BookingStatus;
  startsAt: string;
  location: { latitude: number; longitude: number; updatedAt: string } | null;
}

export function TrackingView({ token }: { token: string }) {
  const [data, setData] = useState<TrackingData | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'expired' | 'missing' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    let request = 0;
    async function refresh() {
      const current = ++request;
      try {
        const response = await fetch(`${liveApiUrl()}/tracking/${encodeURIComponent(token)}`, {
          cache: 'no-store', referrerPolicy: 'no-referrer',
        });
        if (!active || current !== request) return;
        if (response.status === 410 || response.status === 404) {
          setData(null);
          setState(response.status === 410 ? 'expired' : 'missing');
          return;
        }
        if (!response.ok) throw new Error('Tracking unavailable');
        const result = await response.json() as TrackingData;
        if (active && current === request) { setData(result); setState('ready'); }
      } catch {
        if (active && current === request) { setData(null); setState('error'); }
      }
    }
    void refresh();
    const socket = io(liveApiUrl(), { auth: { trackingToken: token } });
    socket.on('connect', () => void refresh());
    socket.on('jobs.changed', () => void refresh());
    // Poll as a fallback and clear stale location after its freshness window.
    const timer = window.setInterval(() => void refresh(), 30_000);
    return () => { active = false; window.clearInterval(timer); socket.disconnect(); };
  }, [token, attempt]);

  const color = data?.color && /^#[0-9a-f]{6}$/i.test(data.color)
    ? ensureContrast(data.color, '#FFFFFF', 4.5) : '#0B5D66';
  const accent = contrastRatio(color, '#FFFFFF') >= 4.5 ? color : '#0B5D66';
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col gap-5 px-4 py-8">
      <Card className="flex flex-col gap-4">
        <div className="flex items-center gap-3" style={{ color: accent }}>
          {data?.logoUrl && /^https:\/\//i.test(data.logoUrl)
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={data.logoUrl} alt="" referrerPolicy="no-referrer" className="h-12 w-12 rounded-lg object-contain" />
            : <MapPin aria-hidden="true" />}
          <span className="font-semibold">{data?.businessName ?? 'FieldPilot'}</span>
        </div>
        <h1 className="text-2xl font-bold">{t('live.title')}</h1>
        {state === 'loading' && <p role="status">{t('common.loading')}</p>}
        {state === 'expired' && <p role="status">{t('live.expired')}</p>}
        {state === 'missing' && <p role="alert">{t('live.missing')}</p>}
        {state === 'error' && <div role="alert"><p>{t('live.error')}</p>
          <button className="mt-2 min-h-11 underline" onClick={() => setAttempt((n) => n + 1)}>{t('live.retry')}</button>
        </div>}
        {data && <>
          <div className="flex items-center gap-3" aria-live="polite">
            <StatusChip status={data.status} />
            {data.status === 'en_route' && <Radio aria-hidden="true" style={{ color: accent }} className="animate-pulse motion-reduce:animate-none" />}
          </div>
          <Stepper status={data.status} />
          <p>{t('live.scheduled')}: {formatDateTime(data.startsAt, data.timezone)}</p>
          {data.location ? <a
            className="inline-flex min-h-11 items-center gap-2 underline"
            style={{ color: accent }}
            href={`https://www.openstreetmap.org/?mlat=${data.location.latitude}&mlon=${data.location.longitude}#map=16/${data.location.latitude}/${data.location.longitude}`}
            target="_blank" rel="noreferrer"
          ><MapPin aria-hidden="true" />{t('live.location')}</a> : <p>{t('live.noLocation')}</p>}
        </>}
      </Card>
    </main>
  );
}
