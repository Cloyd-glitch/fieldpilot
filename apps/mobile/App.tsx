import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SafeAreaView, StatusBar, StyleSheet } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import * as Crypto from 'expo-crypto';
import { t } from '@fieldpilot/shared/i18n';
import {
  mobileApi,
  NetworkError,
  NotFoundError,
  UnauthorizedError,
  type MobileSession,
  type RemoteAttachment,
} from './src/api';
import { clearSession, loadSession, saveSession } from './src/sessionStore';
import { createSqliteDriver } from './src/offline/sqliteDriver';
import { OfflineSyncEngine } from './src/offline/syncEngine';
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
  const [isOffline, setIsOffline] = useState(false);
  const [jobs, setJobs] = useState<CachedJob[]>([]);
  const [pendingByJob, setPendingByJob] = useState<Record<string, number>>({});
  const [totalPending, setTotalPending] = useState(0);
  const [loadingJobs, setLoadingJobs] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [jobsError, setJobsError] = useState<string | null>(null);

  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [localAttachments, setLocalAttachments] = useState<LocalAttachment[]>([]);
  const [remoteAttachments, setRemoteAttachments] = useState<RemoteAttachment[]>([]);
  const [detailNotFound, setDetailNotFound] = useState(false);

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

    const activeId = jobId !== undefined ? jobId : selectedJobId;
    if (activeId) {
      const atts = await driver.listAttachmentsForJob(activeId);
      setLocalAttachments(atts);
    }
  }, [selectedJobId]);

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

  const syncAndRefresh = useCallback(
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
          await clearSession();
          await driverRef.current.clearAll();
          setSession(null);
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
      {!session ? (
        <LoginScreen
          onLoggedIn={async (newSession) => {
            await saveSession(newSession);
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
            await engineRef.current.queuePhoto(selectedJobId, uri, mimeType);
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
            try {
              if (!isOffline) {
                await mobileApi.logout(session.token);
              }
            } catch {
              // Ignore network errors on logout once technician confirmed
            }
            await clearSession();
            await driverRef.current.clearAll();
            setJobs([]);
            setSelectedJobId(null);
            setSession(null);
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
