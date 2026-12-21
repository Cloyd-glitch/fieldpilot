import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SafeAreaView, StatusBar, StyleSheet } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { io } from 'socket.io-client';
import * as Crypto from 'expo-crypto';
import { t } from '@fieldpilot/shared/i18n';
import {
  mobileApi,
  getApiBaseUrl,
  NetworkError,
  NotFoundError,
  UnauthorizedError,
  type MobileSession,
  type RemoteAttachment,
} from './src/api';
import { clearSession, loadSession, saveSession } from './src/sessionStore';
import { createSqliteDriver } from './src/offline/sqliteDriver';
import { OfflineSyncEngine } from './src/offline/syncEngine';
import { clearStoredPhotos, persistPhoto } from './src/offline/photoStorage';
import { canResumeSession } from './src/offline/sessionOwnership';
import type { CachedJob, LocalAttachment, SyncTransport } from './src/offline/types';
import { ThemeProvider, useTheme } from './src/theme';
import { ListSkeleton, ToastProvider, useToast, type StrokePoint } from './src/components/ui';
import { LoginScreen } from './src/screens/LoginScreen';
import { JobsScreen } from './src/screens/JobsScreen';
import { JobDetailScreen } from './src/screens/JobDetailScreen';

function FieldPilotMobileApp() {
  const { mode, palette } = useTheme();
  const { showToast } = useToast();

  const driverRef = useRef(createSqliteDriver());
  const engineRef = useRef(
    new OfflineSyncEngine(driverRef.current, () => Crypto.randomUUID()),
  );

  const [booting, setBooting] = useState(true);
  const [session, setSession] = useState<MobileSession | null>(null);
  const [reauthRequired, setReauthRequired] = useState(false);
  const reauthRef = useRef(false);
  const syncPromiseRef = useRef<Promise<void> | null>(null);
  const syncRequestedRef = useRef(false);
  const [isOffline, setIsOffline] = useState(false);
  const [jobs, setJobs] = useState<CachedJob[]>([]);
  const [pendingByJob, setPendingByJob] = useState<Record<string, number>>({});
  const [totalPending, setTotalPending] = useState(0);
  const [loadingJobs, setLoadingJobs] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [jobsError, setJobsError] = useState<string | null>(null);

  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const selectedJobRef = useRef<string | null>(null);
  useEffect(() => { selectedJobRef.current = selectedJobId; }, [selectedJobId]);
  const [localAttachments, setLocalAttachments] = useState<LocalAttachment[]>([]);
  const [remoteAttachments, setRemoteAttachments] = useState<RemoteAttachment[]>([]);
  const [detailNotFound, setDetailNotFound] = useState(false);

  const clearLocalData = useCallback(async () => {
    await syncPromiseRef.current;
    clearStoredPhotos();
    await driverRef.current.clearAll();
    await clearSession();
    reauthRef.current = false;
    setReauthRequired(false);
    setJobs([]);
    setPendingByJob({});
    setTotalPending(0);
    setSelectedJobId(null);
    setLocalAttachments([]);
    setRemoteAttachments([]);
    setSession(null);
  }, []);

  const reloadLocalState = useCallback(async (jobId?: string | null) => {
    const driver = driverRef.current;
    const [cached, pending] = await Promise.all([
      driver.listJobs(),
      driver.listPendingMutations(),
    ]);
    const counts: Record<string, number> = {};
    for (const mut of pending) {
      counts[mut.bookingId] = (counts[mut.bookingId] ?? 0) + 1;
    }
    setJobs(cached);
    setPendingByJob(counts);
    setTotalPending(pending.length);

    const activeId = jobId !== undefined ? jobId : selectedJobRef.current;
    if (activeId) {
      const atts = await driver.listAttachmentsForJob(activeId);
      setLocalAttachments(atts);
    }
  }, []);

  const makeTransport = useCallback(
    (token: string): SyncTransport => ({
      replayStatus: (bookingId, mutationId, baseVersion, status) =>
        mobileApi.replayStatus(token, bookingId, mutationId, baseVersion, status),
      uploadPhoto: (bookingId, mutationId, localUri, mimeType) =>
        mobileApi.uploadPhoto(token, bookingId, mutationId, localUri, mimeType),
      uploadSignature: (bookingId, payload) =>
        mobileApi.uploadSignature(token, bookingId, payload),
    }),
    [],
  );

  const performSync = useCallback(
    async (activeSession: MobileSession) => {
      setSyncing(true);
      setLoadingJobs(true);
      setJobsError(null);
      try {
        const result = await engineRef.current.flushOutbox(
          makeTransport(activeSession.token),
        );
        if (result.conflicts.length > 0) {
          showToast(result.conflicts[0].reason, 'danger');
        }
        if (!result.stoppedByNetwork) {
          const serverJobs = await mobileApi.listBookings(activeSession.token);
          await driverRef.current.upsertJobsFromServer(serverJobs);
        }
      } catch (err) {
        if (err instanceof UnauthorizedError) {
          reauthRef.current = true;
          setReauthRequired(true);
          return;
        }
        if (err instanceof NetworkError) {
          setJobsError(t('mobile.jobs.errorLoad'));
        } else {
          setJobsError(err instanceof Error ? err.message : t('mobile.jobs.errorLoad'));
        }
      } finally {
        await reloadLocalState();
        setSyncing(false);
        setLoadingJobs(false);
      }
    },
    [makeTransport, reloadLocalState, showToast],
  );

  const syncAndRefresh = useCallback((activeSession: MobileSession): Promise<void> => {
    if (reauthRef.current) return Promise.resolve();
    if (syncPromiseRef.current) {
      syncRequestedRef.current = true;
      return syncPromiseRef.current;
    }
    const run = async () => {
      do {
        syncRequestedRef.current = false;
        await performSync(activeSession);
      } while (syncRequestedRef.current && !reauthRef.current);
    };
    const promise = run().finally(() => { syncPromiseRef.current = null; });
    syncPromiseRef.current = promise;
    return promise;
  }, [performSync]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      await engineRef.current.init();
      const stored = await loadSession();
      if (!mounted) return;
      if (stored) {
        setSession(stored);
        await reloadLocalState(null);
        await syncAndRefresh(stored);
      }
      if (mounted) setBooting(false);
    })();
    return () => {
      mounted = false;
    };
  }, [reloadLocalState, syncAndRefresh]);

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      const offline = state.isConnected === false || state.isInternetReachable === false;
      setIsOffline(offline);
      if (!offline && session) {
        void syncAndRefresh(session);
      }
    });
    return () => unsubscribe();
  }, [session, syncAndRefresh]);

  useEffect(() => {
    if (!session) return;
    const socket = io(getApiBaseUrl(), { auth: { token: session.token } });
    const refresh = () => { void syncAndRefresh(session); };
    socket.on('connect', refresh);
    socket.on('jobs.changed', refresh);
    socket.on('disconnect', (reason) => {
      if (reason === 'io server disconnect') refresh();
    });
    socket.on('connect_error', (error) => {
      if (error.message === 'Authentication required') refresh();
    });
    return () => { socket.disconnect(); };
  }, [session, syncAndRefresh]);

  const openJob = useCallback(
    async (bookingId: string) => {
      setSelectedJobId(bookingId);
      setDetailNotFound(false);
      setRemoteAttachments([]);
      await reloadLocalState(bookingId);

      if (!session || isOffline) return;
      try {
        const detail = await mobileApi.getBooking(session.token, bookingId);
        setRemoteAttachments(detail.attachments ?? []);
        const pending = await driverRef.current.countPendingForJob(bookingId);
        if (pending === 0) {
          await driverRef.current.upsertSingleJobFromServer(detail);
          await reloadLocalState(bookingId);
        }
      } catch (err) {
        if (err instanceof NotFoundError) {
          setDetailNotFound(true);
        }
      }
    },
    [isOffline, reloadLocalState, session],
  );

  const selectedJob = useMemo(
    () => jobs.find((j) => j.id === selectedJobId) ?? null,
    [jobs, selectedJobId],
  );

  if (booting) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: palette.canvas, padding: 16 }]}>
        <StatusBar barStyle={mode === 'dark' ? 'light-content' : 'dark-content'} />
        <ListSkeleton rows={3} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.canvas }]}>
      <StatusBar barStyle={mode === 'dark' ? 'light-content' : 'dark-content'} />
      {!session || reauthRequired ? (
        <LoginScreen
          notice={reauthRequired ? t('mobile.auth.reauthenticate') : undefined}
          businessId={reauthRequired ? session?.business.id : undefined}
          pendingCount={totalPending}
          onDiscardSavedWork={reauthRequired ? clearLocalData : undefined}
          onLoggedIn={async (newSession) => {
            if (reauthRequired && session && !canResumeSession(session, newSession)) {
              throw new Error(t('mobile.auth.sameAccount'));
            }
            await saveSession(newSession);
            reauthRef.current = false;
            setReauthRequired(false);
            setSession(newSession);
            await syncAndRefresh(newSession);
          }}
        />
      ) : selectedJobId ? (
        <JobDetailScreen
          session={session}
          job={selectedJob}
          localAttachments={localAttachments}
          remoteAttachments={remoteAttachments}
          pendingCount={pendingByJob[selectedJobId] ?? 0}
          isOffline={isOffline}
          notFoundError={detailNotFound}
          onBack={() => {
            setSelectedJobId(null);
            setDetailNotFound(false);
          }}
          onAdvanceStatus={async (targetStatus) => {
            await engineRef.current.queueStatusChange(selectedJobId, targetStatus);
            await reloadLocalState(selectedJobId);
            if (!isOffline) {
              await syncAndRefresh(session);
            }
          }}
          onAddPhoto={async (uri, mimeType) => {
            const savedUri = await persistPhoto(uri, mimeType, Crypto.randomUUID());
            await engineRef.current.queuePhoto(selectedJobId, savedUri, mimeType);
            await reloadLocalState(selectedJobId);
            if (!isOffline) {
              await syncAndRefresh(session);
            }
          }}
          onSaveSignature={async (payload: {
            width: number;
            height: number;
            strokes: StrokePoint[][];
          }) => {
            await engineRef.current.queueSignature(selectedJobId, payload);
            await reloadLocalState(selectedJobId);
            if (!isOffline) {
              await syncAndRefresh(session);
            }
          }}
        />
      ) : (
        <JobsScreen
          session={session}
          jobs={jobs}
          pendingByJob={pendingByJob}
          totalPending={totalPending}
          isOffline={isOffline}
          loading={loadingJobs}
          syncing={syncing}
          error={jobsError}
          onRefresh={() => syncAndRefresh(session)}
          onSyncNow={() => syncAndRefresh(session)}
          onOpenJob={(id) => void openJob(id)}
          onConfirmLogout={async () => {
            await syncPromiseRef.current;
            try {
              if (!isOffline) {
                await mobileApi.logout(session.token);
              }
            } catch {
              // Ignore network errors on logout once technician confirmed
            }
            try {
              await clearLocalData();
            } catch {
              setJobsError(t('mobile.logout.error'));
              return;
            }
          }}
        />
      )}
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <FieldPilotMobileApp />
      </ToastProvider>
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
});
