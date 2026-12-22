'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { io } from 'socket.io-client';
import { liveApiUrl } from '@/lib/live';
import Link from 'next/link';
import { Calendar, Plus, Radio, WifiOff } from 'lucide-react';
import {
  formatDateTime,
  formatDateKey,
  formatTime,
  zonedWallTimeToIso,
  t,
  type BookingStatus,
} from '@fieldpilot/shared';
import {
  ApiError,
  authApi,
  bookingsApi,
  customersApi,
  staffApi,
  type BookingRecord,
  type CustomerRecord,
  type SessionInfo,
  type StaffMember,
} from '@/lib/api';
import { useRemoteResource } from '@/lib/useRemoteResource';
import { AppShell } from '@/components/AppShell';
import {
  Button,
  Card,
  Dialog,
  EmptyState,
  ErrorBanner,
  JobCard,
  KpiCard,
  ListSkeleton,
  StatusChip,
  TableCell,
  TableContainer,
  TableHeaderRow,
  TableRow,
  useToast,
} from '@/components/ui';

interface BookingsBundle {
  session: SessionInfo;
  bookings: BookingRecord[];
  customers: CustomerRecord[];
  staff: StaffMember[];
}

function getLocalHour(iso: string, timeZone: string): number {
  const hourStr = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    hour: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(iso));
  return Number(hourStr);
}

function getNextAction(
  status: BookingStatus,
): { target: BookingStatus; label: string } | null {
  if (status === 'assigned') {
    return { target: 'en_route', label: t('bookings.action.markEnRoute') };
  }
  if (status === 'en_route') {
    return { target: 'in_progress', label: t('bookings.action.markInProgress') };
  }
  if (status === 'in_progress') {
    return { target: 'done', label: t('bookings.action.markDone') };
  }
  return null;
}

export default function BookingsPage() {
  const { showToast } = useToast();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<BookingRecord | null>(null);
  const [selectedBoardDate, setSelectedBoardDate] = useState('');

  const fetchBookings = useCallback(async (): Promise<BookingsBundle> => {
    const me = await authApi.me();
    const [bookings, customers, staff] = await Promise.all([
      bookingsApi.list(),
      me.role === 'technician' ? Promise.resolve([]) : customersApi.list(),
      me.role === 'technician' ? Promise.resolve([]) : staffApi.list(),
    ]);
    return { session: me, bookings, customers, staff };
  }, []);

  const { data, setData, loading, error, retry, refresh } = useRemoteResource(
    fetchBookings,
    t('bookings.error.load'),
  );

  const session = data?.session ?? null;
  const [liveConnected, setLiveConnected] = useState(false);
  const sessionId = session?.user.id;
  const businessId = session?.business.id;
  useEffect(() => {
    if (!sessionId || !businessId) return;
    const socket = io(liveApiUrl(), { withCredentials: true });
    socket.on('connect', () => { setLiveConnected(true); refresh(); });
    socket.on('disconnect', (reason) => {
      setLiveConnected(false);
      if (reason === 'io server disconnect') refresh();
    });
    socket.on('connect_error', (error) => {
      setLiveConnected(false);
      if (error.message === 'Authentication required') refresh();
    });
    socket.on('jobs.changed', refresh);
    return () => { socket.disconnect(); };
  }, [sessionId, businessId, refresh]);

  async function copyTracking(booking: BookingRecord) {
    try {
      const { token } = await bookingsApi.issueTracking(booking.id);
      const url = `${window.location.origin}/track/${token}`;
      try {
        await navigator.clipboard.writeText(url);
        showToast(t('live.copied'));
      } catch {
        window.prompt(t('live.copyPrompt'), url);
      }
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : t('live.linkError'), 'danger');
    }
  }
  const bookings = useMemo(() => data?.bookings ?? [], [data?.bookings]);
  const customers = useMemo(() => data?.customers ?? [], [data?.customers]);
  const staff = useMemo(() => data?.staff ?? [], [data?.staff]);

  const customerMap = useMemo(() => {
    const map = new Map<string, CustomerRecord>();
    for (const c of customers) map.set(c.id, c);
    return map;
  }, [customers]);

  const staffMap = useMemo(() => {
    const map = new Map<string, StaffMember>();
    for (const s of staff) map.set(s.userId, s);
    return map;
  }, [staff]);

  const technicians = useMemo(
    () => staff.filter((s) => s.role === 'technician'),
    [staff],
  );

  const timezone = session?.business.timezone ?? 'Asia/Manila';
  const boardDate = selectedBoardDate || formatDateKey(bookings[0]?.startsAt ?? new Date(), timezone);
  const dayBookings = bookings.filter((booking) => formatDateKey(booking.startsAt, timezone) === boardDate);
  const boardHours = Array.from(
    new Set([8, 9, 10, 11, 12, 13, 14, 15, 16, 17, ...dayBookings.map((b) => getLocalHour(b.startsAt, timezone))]),
  ).sort((a, b) => a - b);
  const canDispatch = session?.role !== 'technician';

  const kpis = useMemo(() => {
    const active = bookings.filter(
      (b) => b.status === 'en_route' || b.status === 'in_progress',
    ).length;
    const unassigned = bookings.filter(
      (b) => b.status === 'booked' && !b.technicianId,
    ).length;
    return { total: bookings.length, active, unassigned };
  }, [bookings]);

  const boardRows = useMemo(() => {
    const rows: { id: string | null; label: string }[] = technicians.map((tech) => ({
      id: tech.userId,
      label: tech.email,
    }));
    rows.push({ id: null, label: t('bookings.board.unassignedRow') });
    return rows;
  }, [technicians]);

  async function handleStatusChange(booking: BookingRecord, status: BookingStatus) {
    if (busyId) return;
    setBusyId(booking.id);
    try {
      const updated = await bookingsApi.updateStatus(booking.id, status);
      setData((prev) =>
        prev
          ? {
              ...prev,
              bookings: prev.bookings.map((b) => (b.id === updated.id ? updated : b)),
            }
          : prev,
      );
      showToast(
        t('bookings.toast.statusUpdated', {
          status: t(`status.${status}`),
        }),
      );
    } catch (err) {
      showToast(
        err instanceof ApiError ? err.message : t('bookings.error.save'),
        'danger',
      );
    } finally {
      setBusyId(null);
      setCancelTarget(null);
    }
  }

  function renderBookingActions(booking: BookingRecord) {
    const next = getNextAction(booking.status);
    const canCancel =
      canDispatch &&
      (booking.status === 'draft' ||
        booking.status === 'booked' ||
        booking.status === 'assigned');

    const canTrack = canDispatch && booking.status !== 'done' && booking.status !== 'cancelled';
    if (!next && !canCancel && !canTrack) return null;

    return (
      <div className="flex flex-wrap items-center gap-2">
        {next && (
          <Button
            size="sm"
            variant="secondary"
            loading={busyId === booking.id}
            onClick={() => void handleStatusChange(booking, next.target)}
          >
            {next.label}
          </Button>
        )}
        {canCancel && (
          <Button
            size="sm"
            variant="ghost"
            disabled={busyId === booking.id}
            onClick={() => setCancelTarget(booking)}
          >
            {t('bookings.action.cancel')}
          </Button>
        )}
        {canTrack && (
          <Button size="sm" variant="ghost" onClick={() => void copyTracking(booking)}>
            {t('live.copy')}
          </Button>
        )}
      </div>
    );
  }

  return (
    <AppShell session={session}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[var(--fp-ink)]">
            {t('bookings.title')}
          </h1>
          {session && <p role="status" className="mt-1 flex items-center gap-2 text-sm text-[var(--fp-ink-muted)]">
            {liveConnected ? <Radio aria-hidden="true" className="h-4 w-4 text-[var(--fp-brand-teal)]" /> :
              <WifiOff aria-hidden="true" className="h-4 w-4" />}
            {t(liveConnected ? 'live.connected' : 'live.reconnecting')}
          </p>}
          <p className="mt-1 text-sm text-[var(--fp-ink-muted)]">
            {t('bookings.subtitle')} · {t('common.timezoneNote', { timezone })}
          </p>
        </div>

        {canDispatch && bookings.length > 0 && (
          <Link href="/bookings/new">
            <Button variant="primary">
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{t('bookings.action.new')}</span>
            </Button>
          </Link>
        )}
      </div>

      {loading ? (
        <ListSkeleton rows={4} />
      ) : error ? (
        <ErrorBanner message={error} onRetry={retry} />
      ) : bookings.length === 0 ? (
        <EmptyState
          icon={Calendar}
          title={t('bookings.empty.title')}
          body={t('bookings.empty.body')}
          action={
            canDispatch ? (
              <Link href="/bookings/new">
                <Button variant="primary">{t('bookings.empty.cta')}</Button>
              </Link>
            ) : undefined
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <KpiCard label={t('bookings.kpi.total')} value={kpis.total} />
            <KpiCard label={t('bookings.kpi.active')} value={kpis.active} />
            <KpiCard label={t('bookings.kpi.unassigned')} value={kpis.unassigned} />
          </div>

          {canDispatch && (
            <section className="hidden md:block">
              <Card className="overflow-hidden p-0">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--fp-line)] px-4 py-3">
                  <h2
                    id="schedule-board-heading"
                    className="text-sm font-semibold text-[var(--fp-ink)]"
                  >
                    {t('bookings.board.title')}
                  </h2>
                  <label className="flex items-center gap-2 text-sm text-[var(--fp-ink)]">
                    {t('bookings.board.date')}
                    <input
                      type="date"
                      value={boardDate}
                      onChange={(event) => setSelectedBoardDate(event.target.value)}
                      className="min-h-10 rounded-[12px] border border-[var(--fp-line-control)] bg-[var(--fp-surface)] px-3 text-[var(--fp-ink)]"
                    />
                  </label>
                </div>
                <div tabIndex={0} role="region" aria-labelledby="schedule-board-heading" className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <TableHeaderRow>
                        <TableCell header>{t('bookings.table.technician')}</TableCell>
                        {boardHours.map((hour) => (
                          <TableCell key={hour} header>
                            {formatTime(zonedWallTimeToIso(boardDate, `${String(hour).padStart(2, '0')}:00`, timezone), timezone)}
                          </TableCell>
                        ))}
                      </TableHeaderRow>
                    </thead>
                    <tbody>
                      {boardRows.map((row) => {
                        const rowJobs = dayBookings.filter((b) =>
                          row.id === null
                            ? b.technicianId === null
                            : b.technicianId === row.id,
                        );
                        return (
                          <TableRow key={row.id ?? 'unassigned'}>
                            <TableCell className="align-top font-semibold whitespace-nowrap">
                              {row.label}
                            </TableCell>
                            {boardHours.map((hour) => {
                              const cellJobs = rowJobs.filter(
                                (b) => getLocalHour(b.startsAt, timezone) === hour,
                              );
                              return (
                                <TableCell key={hour} className="min-w-40 align-top">
                                  {cellJobs.length === 0 ? (
                                    <span className="text-xs text-[var(--fp-ink-muted)]">
                                      {t('common.notProvided')}
                                    </span>
                                  ) : (
                                    <div className="flex flex-col gap-2">
                                      {cellJobs.map((job) => {
                                        const cust = customerMap.get(job.customerId);
                                        return (
                                          <div
                                            key={job.id}
                                            className="rounded-[10px] border border-[var(--fp-line)] bg-[var(--fp-canvas)] p-2.5"
                                          >
                                            <div className="flex items-center justify-between gap-2">
                                              <span className="truncate font-semibold text-[var(--fp-ink)]">
                                                {cust?.name ?? job.customerId.slice(0, 8)}
                                              </span>
                                              <StatusChip status={job.status} />
                                            </div>
                                            <p className="mt-1 text-xs text-[var(--fp-ink-muted)] tabular-nums">
                                              {formatTime(job.startsAt, timezone)} –{' '}
                                              {formatTime(job.endsAt, timezone)}
                                            </p>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  )}
                                </TableCell>
                              );
                            })}
                          </TableRow>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </Card>
            </section>
          )}

          {/* Mobile & narrow viewport cards (360px friendly, zero horizontal overflow) */}
          <div className="flex flex-col gap-3 md:hidden">
            {bookings.map((booking) => {
              const customer = customerMap.get(booking.customerId);
              const tech = booking.technicianId
                ? staffMap.get(booking.technicianId)
                : undefined;

              return (
                <JobCard
                  key={booking.id}
                  customerName={customer?.name ?? booking.customerId.slice(0, 8)}
                  address={booking.serviceAddress ?? customer?.address}
                  technicianLabel={tech?.email ?? null}
                  startsAt={booking.startsAt}
                  endsAt={booking.endsAt}
                  timezone={timezone}
                  status={booking.status}
                  headingLevel="h2"
                  actions={renderBookingActions(booking)}
                />
              );
            })}
          </div>

          {/* Desktop quiet table */}
          <div className="hidden md:block">
            <TableContainer caption={t('bookings.title')}>
              <thead>
                <TableHeaderRow>
                  <TableCell header>{t('bookings.table.customer')}</TableCell>
                  <TableCell header>{t('bookings.table.time')}</TableCell>
                  <TableCell header>{t('bookings.table.technician')}</TableCell>
                  <TableCell header>{t('bookings.table.status')}</TableCell>
                  <TableCell header>{t('bookings.table.actions')}</TableCell>
                </TableHeaderRow>
              </thead>
              <tbody>
                {bookings.map((booking) => {
                  const customer = customerMap.get(booking.customerId);
                  const tech = booking.technicianId
                    ? staffMap.get(booking.technicianId)
                    : undefined;

                  return (
                    <TableRow key={booking.id}>
                      <TableCell>
                        <div className="font-semibold text-[var(--fp-ink)]">
                          {customer?.name ?? booking.customerId.slice(0, 8)}
                        </div>
                        {customer?.address && (
                          <div className="text-xs text-[var(--fp-ink-muted)]">
                            {customer.address}
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        {formatDateTime(booking.startsAt, timezone)} –{' '}
                        {formatTime(booking.endsAt, timezone)}
                      </TableCell>
                      <TableCell>
                        {tech?.email ?? t('bookings.field.unassigned')}
                      </TableCell>
                      <TableCell>
                        <StatusChip status={booking.status} />
                      </TableCell>
                      <TableCell>{renderBookingActions(booking)}</TableCell>
                    </TableRow>
                  );
                })}
              </tbody>
            </TableContainer>
          </div>
        </>
      )}

      <Dialog
        open={cancelTarget !== null}
        onClose={() => setCancelTarget(null)}
        title={t('bookings.cancelDialog.title')}
        description={
          cancelTarget
            ? t('bookings.cancelDialog.body', {
                customer:
                  customerMap.get(cancelTarget.customerId)?.name ??
                  cancelTarget.customerId.slice(0, 8),
              })
            : undefined
        }
      >
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setCancelTarget(null)}>
            {t('common.cancel')}
          </Button>
          <Button
            variant="danger"
            loading={cancelTarget !== null && busyId === cancelTarget.id}
            onClick={() => {
              if (cancelTarget) {
                void handleStatusChange(cancelTarget, 'cancelled');
              }
            }}
          >
            {t('bookings.cancelDialog.confirm')}
          </Button>
        </div>
      </Dialog>
    </AppShell>
  );
}
