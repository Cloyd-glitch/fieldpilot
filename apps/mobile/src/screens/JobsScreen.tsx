import { useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Briefcase, LogOut, Moon, RefreshCw, Sun } from 'lucide-react-native';
import { t } from '@fieldpilot/shared/i18n';
import type { MobileSession } from '../api';
import type { CachedJob } from '../offline/types';
import { useTheme } from '../theme';
import {
  Button,
  Dialog,
  EmptyState,
  ErrorBanner,
  FieldPilotLogo,
  JobCard,
  ListSkeleton,
  OfflineBadge,
  OfflineBanner,
} from '../components/ui';

export function JobsScreen({
  session,
  jobs,
  pendingByJob,
  totalPending,
  isOffline,
  loading,
  syncing,
  error,
  onRefresh,
  onSyncNow,
  onOpenJob,
  onConfirmLogout,
}: {
  session: MobileSession;
  jobs: CachedJob[];
  pendingByJob: Record<string, number>;
  totalPending: number;
  isOffline: boolean;
  loading: boolean;
  syncing: boolean;
  error: string | null;
  onRefresh: () => Promise<void>;
  onSyncNow: () => Promise<void>;
  onOpenJob: (bookingId: string) => void;
  onConfirmLogout: () => Promise<void>;
}) {
  const { mode, toggleMode, palette, radius, spacing, typography, borders } = useTheme();
  const [logoutDialogOpen, setLogoutDialogOpen] = useState(false);

  const activeJobs = jobs.filter((j) => j.status !== 'done' && j.status !== 'cancelled');
  const nextJob = activeJobs[0] ?? jobs[0] ?? null;
  const remainingJobs = nextJob ? jobs.filter((j) => j.id !== nextJob.id) : [];

  function handleLogoutPress() {
    setLogoutDialogOpen(true);
  }

  return (
    <View style={[styles.root, { backgroundColor: palette.canvas }]}>
      <View
        style={[
          styles.header,
          {
            backgroundColor: palette.surface,
            borderBottomColor: palette.line,
            borderBottomWidth: borders.width,
            paddingHorizontal: spacing[4],
            paddingVertical: spacing[3],
          },
        ]}
      >
        <View style={styles.headerTop}>
          <FieldPilotLogo />
          <OfflineBadge isOffline={isOffline} pendingCount={totalPending} />
        </View>

        <View style={[styles.headerControls, { marginTop: spacing[2], gap: spacing[2] }]}>
          <Text
            numberOfLines={1}
            style={{
              flex: 1,
              color: palette.inkMuted,
              fontSize: typography.size.xs,
              fontWeight: '600',
            }}
          >
            {session.business.name} · {session.user.email}
          </Text>

          <Pressable
            onPress={toggleMode}
            accessibilityRole="button"
            accessibilityLabel={mode === 'dark' ? t('mobile.theme.light') : t('mobile.theme.dark')}
            style={[
              styles.iconButton,
              {
                borderColor: palette.lineControl,
                borderWidth: borders.width,
                borderRadius: radius.md,
              },
            ]}
          >
            {mode === 'dark' ? (
              <Sun size={18} color={palette.ink} />
            ) : (
              <Moon size={18} color={palette.ink} />
            )}
          </Pressable>

          <Pressable
            onPress={handleLogoutPress}
            accessibilityRole="button"
            accessibilityLabel={t('nav.signOut')}
            style={[
              styles.iconButton,
              {
                borderColor: palette.lineControl,
                borderWidth: borders.width,
                borderRadius: radius.md,
              },
            ]}
          >
            <LogOut size={18} color={palette.ink} />
          </Pressable>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={{
          padding: spacing[4],
          paddingBottom: spacing[16],
          gap: spacing[4],
        }}
        refreshControl={
          <RefreshControl refreshing={loading} onRefresh={() => void onRefresh()} />
        }
      >
        <View style={styles.titleRow}>
          <View style={{ flex: 1 }}>
            <Text
              style={{
                color: palette.ink,
                fontSize: typography.size['2xl'],
                lineHeight: typography.lineHeight['2xl'],
                fontWeight: '700',
              }}
            >
              {t('mobile.jobs.title')}
            </Text>
            <Text
              style={{
                color: palette.inkMuted,
                fontSize: typography.size.xs,
              }}
            >
              {t('common.timezoneNote', { timezone: session.business.timezone })}
            </Text>
          </View>
        </View>

        {isOffline ? <OfflineBanner /> : null}
        {error ? <ErrorBanner message={error} onRetry={() => void onRefresh()} /> : null}

        {loading && jobs.length === 0 ? (
          <ListSkeleton rows={3} />
        ) : jobs.length === 0 ? (
          <EmptyState
            icon={<Briefcase size={24} color={palette.brandTeal} />}
            title={t('mobile.jobs.emptyTitle')}
            body={t('mobile.jobs.emptyBody')}
          />
        ) : (
          <View style={{ gap: spacing[4] }}>
            {nextJob ? (
              <JobCard
                featured
                customerName={nextJob.customerName}
                address={nextJob.customerAddress}
                startsAt={nextJob.startsAt}
                endsAt={nextJob.endsAt}
                timezone={session.business.timezone}
                status={nextJob.status}
                waitingCount={pendingByJob[nextJob.id] ?? 0}
                conflictNotice={nextJob.conflictReason}
                onPress={() => onOpenJob(nextJob.id)}
              />
            ) : null}

            {remainingJobs.length > 0 ? (
              <View style={{ gap: spacing[3] }}>
                <Text
                  style={{
                    color: palette.inkMuted,
                    fontSize: typography.size.sm,
                    fontWeight: '700',
                  }}
                >
                  {t('mobile.jobs.upcoming')}
                </Text>
                {remainingJobs.map((job) => (
                  <JobCard
                    key={job.id}
                    customerName={job.customerName}
                    address={job.customerAddress}
                    startsAt={job.startsAt}
                    endsAt={job.endsAt}
                    timezone={session.business.timezone}
                    status={job.status}
                    waitingCount={pendingByJob[job.id] ?? 0}
                    conflictNotice={job.conflictReason}
                    onPress={() => onOpenJob(job.id)}
                  />
                ))}
              </View>
            ) : null}
          </View>
        )}
      </ScrollView>

      {totalPending > 0 && !isOffline ? (
        <View
          style={[
            styles.bottomBar,
            {
              backgroundColor: palette.surface,
              borderTopColor: palette.line,
              borderTopWidth: borders.width,
              padding: spacing[4],
            },
          ]}
        >
          <Button
            variant="primary"
            fullWidth
            loading={syncing}
            icon={<RefreshCw size={18} color={palette.onBrand} />}
            label={
              syncing
                ? t('mobile.sync.syncing')
                : `${t('mobile.sync.syncNow')} (${totalPending})`
            }
            onPress={() => void onSyncNow()}
          />
        </View>
      ) : null}

      <Dialog
        visible={logoutDialogOpen}
        title={totalPending > 0 ? t('mobile.logout.unsentTitle') : t('mobile.logout.cachedTitle')}
        description={totalPending > 0 ? t('mobile.logout.unsentBody', { count: totalPending }) : t('mobile.logout.cachedBody')}
        onClose={() => setLogoutDialogOpen(false)}
      >
        <Button
          variant="secondary"
          fullWidth
          label={t('mobile.logout.stay')}
          onPress={() => setLogoutDialogOpen(false)}
        />
        <Button
          variant="danger"
          fullWidth
          label={totalPending > 0 ? t('mobile.logout.confirm') : t('nav.signOut')}
          onPress={() => {
            setLogoutDialogOpen(false);
            void onConfirmLogout();
          }}
        />
      </Dialog>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  header: {
    width: '100%',
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  headerControls: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconButton: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  bottomBar: {
    width: '100%',
  },
});
