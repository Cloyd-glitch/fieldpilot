import { useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { LocationSharing } from '../components/LocationSharing';
import { AlertTriangle, ArrowLeft, Camera, CheckCircle2, Clock, Image as ImageIcon } from 'lucide-react-native';
import type { BookingStatus } from '@fieldpilot/shared';
import { formatDateTime, formatTime, t } from '@fieldpilot/shared/i18n';
import { getApiBaseUrl, type MobileSession, type RemoteAttachment } from '../api';
import type { CachedJob, LocalAttachment } from '../offline/types';
import { useTheme } from '../theme';
import {
  Button,
  Card,
  ErrorBanner,
  OfflineBadge,
  OfflineBanner,
  SignaturePad,
  StatusChip,
  Stepper,
  TableRow,
  useToast,
  type StrokePoint,
} from '../components/ui';

function getNextStep(
  status: BookingStatus,
): { target: 'en_route' | 'in_progress' | 'done'; label: string } | null {
  if (status === 'assigned') {
    return { target: 'en_route', label: t('mobile.detail.nextActionEnRoute') };
  }
  if (status === 'en_route') {
    return { target: 'in_progress', label: t('mobile.detail.nextActionStart') };
  }
  if (status === 'in_progress') {
    return { target: 'done', label: t('mobile.detail.nextActionDone') };
  }
  return null;
}

export function JobDetailScreen({
  session,
  job,
  localAttachments,
  remoteAttachments,
  pendingCount,
  isOffline,
  notFoundError,
  onBack,
  onAdvanceStatus,
  onAddPhoto,
  onSaveSignature,
}: {
  session: MobileSession;
  job: CachedJob | null;
  localAttachments: LocalAttachment[];
  remoteAttachments: RemoteAttachment[];
  pendingCount: number;
  isOffline: boolean;
  notFoundError: boolean;
  onBack: () => void;
  onAdvanceStatus: (status: 'en_route' | 'in_progress' | 'done') => Promise<void>;
  onAddPhoto: (uri: string, mimeType: string) => Promise<void>;
  onSaveSignature: (payload: {
    width: number;
    height: number;
    strokes: StrokePoint[][];
  }) => Promise<void>;
}) {
  const { palette, radius, spacing, typography, borders } = useTheme();
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);

  async function pickPhoto(fromCamera: boolean) {
    if (busy || !job) return;
    try {
      const perm = fromCamera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) return;
      const options: ImagePicker.ImagePickerOptions = {
        mediaTypes: ['images'],
        quality: 0.75,
      };
      const res = fromCamera
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);
      if (!res.canceled && res.assets[0]) {
        setBusy(true);
        try {
          await onAddPhoto(res.assets[0].uri, res.assets[0].mimeType ?? 'image/jpeg');
          showToast(t('mobile.detail.photoWaiting'));
        } finally {
          setBusy(false);
        }
      }
    } catch {
      showToast(t('mobile.detail.photoSaveError'), 'danger');
    }
  }

  if (notFoundError || !job) {
    return (
      <View style={[styles.root, { backgroundColor: palette.canvas, padding: spacing[4], gap: spacing[4] }]}>
        <Button
          variant="secondary"
          icon={<ArrowLeft size={18} color={palette.ink} />}
          label={t('mobile.detail.back')}
          onPress={onBack}
        />
        <ErrorBanner message={t('mobile.detail.notFound')} />
      </View>
    );
  }

  const nextStep = getNextStep(job.status);
  const canEditAttachments = job.status !== 'cancelled';
  const localPhotos = localAttachments.filter((a) => a.kind === 'photo');
  const localSignatures = localAttachments.filter((a) => a.kind === 'signature');
  const remotePhotos = remoteAttachments.filter(
    (a) =>
      a.kind === 'photo' &&
      !localPhotos.some((l) => l.serverUrl === a.url),
  );
  const hasSignature =
    localSignatures.length > 0 || remoteAttachments.some((a) => a.kind === 'signature');
  const waitingSignature = localSignatures.some((s) => s.syncState === 'waiting');
  const conflictSignature = localSignatures.some((s) => s.syncState === 'conflict');

  const timeRange = `${formatDateTime(job.startsAt, session.business.timezone)} – ${formatTime(
    job.endsAt,
    session.business.timezone,
  )}`;

  return (
    <View style={[styles.root, { backgroundColor: palette.canvas }]}>
      <View
        style={[
          styles.topBar,
          {
            backgroundColor: palette.surface,
            borderBottomColor: palette.line,
            borderBottomWidth: borders.width,
            paddingHorizontal: spacing[4],
            paddingVertical: spacing[3],
          },
        ]}
      >
        <Button
          variant="ghost"
          icon={<ArrowLeft size={18} color={palette.ink} />}
          label={t('mobile.detail.back')}
          onPress={onBack}
        />
        <OfflineBadge isOffline={isOffline} pendingCount={pendingCount} />
      </View>

      <ScrollView
        contentContainerStyle={{
          padding: spacing[4],
          paddingBottom: spacing[16],
          gap: spacing[4],
        }}
      >
        {isOffline ? <OfflineBanner /> : null}
        {job.conflictReason ? <ErrorBanner message={job.conflictReason} /> : null}

        <Card style={{ gap: spacing[3] }}>
          <View style={styles.titleRow}>
            <Text
              style={{
                flex: 1,
                color: palette.ink,
                fontSize: typography.size.xl,
                lineHeight: typography.lineHeight.xl,
                fontWeight: '700',
              }}
            >
              {job.customerName}
            </Text>
            <StatusChip status={job.status} />
          </View>
          <Stepper status={job.status} />
          {job.status === 'en_route' && !isOffline && <LocationSharing token={session.token} bookingId={job.id} />}
        </Card>

        <Card>
          <Text
            style={{
              color: palette.ink,
              fontSize: typography.size.base,
              fontWeight: '700',
              marginBottom: spacing[1],
            }}
          >
            {t('mobile.detail.customerSection')}
          </Text>
          <TableRow label={t('bookings.table.time')} value={timeRange} />
          <TableRow
            label={t('customers.field.phone')}
            value={job.customerPhone ?? t('common.notProvided')}
          />
          <TableRow
            label={t('customers.field.address')}
            value={job.customerAddress ?? t('common.notProvided')}
          />
        </Card>

        <Card style={{ gap: spacing[3] }}>
          <Text
            style={{
              color: palette.ink,
              fontSize: typography.size.base,
              fontWeight: '700',
            }}
          >
            {t('mobile.detail.photosSection')}
          </Text>

          {localPhotos.length === 0 && remotePhotos.length === 0 ? (
            <Text style={{ color: palette.inkMuted, fontSize: typography.size.sm }}>
              {t('mobile.detail.noPhotos')}
            </Text>
          ) : (
            <View style={{ gap: spacing[2] }}>
              {localPhotos.map((att) => (
                <View
                  key={att.mutationId}
                  style={[
                    styles.photoRow,
                    {
                      borderColor: palette.line,
                      borderWidth: borders.width,
                      borderRadius: radius.md,
                      padding: spacing[2],
                      gap: spacing[3],
                    },
                  ]}
                >
                  {att.localUri ? (
                    <Image
                      source={{ uri: att.localUri }}
                      style={[styles.thumb, { borderRadius: radius.sm }]}
                    />
                  ) : null}
                  {att.syncState === 'conflict' ? (
                    <AlertTriangle size={16} color={palette.danger} />
                  ) : att.syncState === 'waiting' ? (
                    <Clock size={16} color={palette.warning} />
                  ) : (
                    <CheckCircle2 size={16} color={palette.success} />
                  )}
                  <Text
                    style={{
                      flex: 1,
                      color: att.syncState === 'conflict' ? palette.danger : att.syncState === 'waiting' ? palette.warning : palette.success,
                      fontSize: typography.size.sm,
                      fontWeight: '600',
                    }}
                  >
                    {att.syncState === 'conflict' ? t('mobile.detail.attachmentConflict') : att.syncState === 'waiting'
                      ? t('mobile.detail.photoWaiting')
                      : t('mobile.detail.photoSynced')}
                  </Text>
                </View>
              ))}

              {remotePhotos.map((att) => (
                <View
                  key={att.id}
                  style={[
                    styles.photoRow,
                    {
                      borderColor: palette.line,
                      borderWidth: borders.width,
                      borderRadius: radius.md,
                      padding: spacing[2],
                      gap: spacing[3],
                    },
                  ]}
                >
                  <Image
                    source={{
                      uri: `${getApiBaseUrl()}${att.url}`,
                      headers: { Authorization: `Bearer ${session.token}` },
                    }}
                    style={[styles.thumb, { borderRadius: radius.sm }]}
                  />
                  <Text
                    style={{
                      flex: 1,
                      color: palette.success,
                      fontSize: typography.size.sm,
                      fontWeight: '600',
                    }}
                  >
                    {t('mobile.detail.photoSynced')}
                  </Text>
                </View>
              ))}
            </View>
          )}

          {canEditAttachments ? (
            <View style={[styles.photoButtons, { gap: spacing[2] }]}>
              <Button
                variant="secondary"
                icon={<Camera size={18} color={palette.ink} />}
                label={t('mobile.detail.addPhoto')}
                disabled={busy}
                onPress={() => void pickPhoto(true)}
                style={{ flex: 1 }}
              />
              <Button
                variant="secondary"
                icon={<ImageIcon size={18} color={palette.ink} />}
                label={t('mobile.detail.choosePhoto')}
                disabled={busy}
                onPress={() => void pickPhoto(false)}
                style={{ flex: 1 }}
              />
            </View>
          ) : null}
        </Card>

        <Card style={{ gap: spacing[3] }}>
          <Text
            style={{
              color: palette.ink,
              fontSize: typography.size.base,
              fontWeight: '700',
            }}
          >
            {t('mobile.detail.signatureSection')}
          </Text>

          {hasSignature ? (
            <View style={styles.sigDoneRow}>
              {conflictSignature ? <AlertTriangle size={20} color={palette.danger} /> : <CheckCircle2
                size={20}
                color={waitingSignature ? palette.warning : palette.success}
              />}
              <Text
                style={{
                  color: conflictSignature ? palette.danger : waitingSignature ? palette.warning : palette.success,
                  fontSize: typography.size.sm,
                  fontWeight: '700',
                }}
              >
                {conflictSignature ? t('mobile.detail.attachmentConflict') : waitingSignature
                  ? t('mobile.detail.signatureWaiting')
                  : t('mobile.detail.signatureSaved')}
              </Text>
            </View>
          ) : canEditAttachments ? (
            <SignaturePad
              saving={busy}
              onSave={async (payload) => {
                setBusy(true);
                try {
                  await onSaveSignature(payload);
                  showToast(t('mobile.detail.signatureWaiting'));
                } finally {
                  setBusy(false);
                }
              }}
            />
          ) : null}
        </Card>
      </ScrollView>

      {/* One high-contrast bottom action bar for one-handed outdoor work */}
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
        {nextStep ? (
          <Button
            variant="primary"
            fullWidth
            loading={busy}
            label={nextStep.label}
            onPress={async () => {
              setBusy(true);
              try {
                await onAdvanceStatus(nextStep.target);
              } finally {
                setBusy(false);
              }
            }}
          />
        ) : (
          <Text
            style={{
              color: job.status === 'cancelled' ? palette.danger : palette.success,
              fontSize: typography.size.sm,
              fontWeight: '700',
              textAlign: 'center',
            }}
          >
            {job.status === 'cancelled'
              ? t('mobile.detail.cancelledNote')
              : t('mobile.detail.completedNote')}
          </Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  photoRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  thumb: {
    width: 56,
    height: 56,
  },
  photoButtons: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  sigDoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  bottomBar: {
    width: '100%',
  },
});
