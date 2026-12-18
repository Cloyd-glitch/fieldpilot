import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Clock, MapPin, UploadCloud } from 'lucide-react-native';
import type { BookingStatus } from '@fieldpilot/shared';
import { formatDateTime, formatTime, t } from '@fieldpilot/shared/i18n';
import { useTheme } from '../../theme';
import { Card } from './Card';
import { StatusChip } from './StatusChip';

export interface JobCardProps {
  customerName: string;
  address?: string | null;
  startsAt: string;
  endsAt: string;
  timezone: string;
  status: BookingStatus;
  featured?: boolean;
  waitingCount?: number;
  conflictNotice?: string | null;
  onPress: () => void;
}

export function JobCard({
  customerName,
  address,
  startsAt,
  endsAt,
  timezone,
  status,
  featured = false,
  waitingCount = 0,
  conflictNotice,
  onPress,
}: JobCardProps) {
  const { palette, spacing, typography, radius } = useTheme();
  const timeRange = `${formatDateTime(startsAt, timezone)} – ${formatTime(endsAt, timezone)}`;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [{ opacity: pressed ? 0.88 : 1 }]}
    >
      <Card accented={featured} style={{ gap: spacing[3] }}>
        {featured && (
          <Text
            style={{
              color: palette.brandTeal,
              fontSize: typography.size.xs,
              lineHeight: typography.lineHeight.xs,
              fontWeight: '700',
              textTransform: 'uppercase',
              letterSpacing: 0.6,
            }}
          >
            {t('mobile.jobs.nextJob')}
          </Text>
        )}

        <View style={styles.headerRow}>
          <Text
            style={{
              flex: 1,
              color: palette.ink,
              fontSize: featured ? typography.size.xl : typography.size.lg,
              lineHeight: featured ? typography.lineHeight.xl : typography.lineHeight.lg,
              fontWeight: '700',
            }}
          >
            {customerName}
          </Text>
          <StatusChip status={status} />
        </View>

        <View style={{ gap: spacing[1] + 2 }}>
          <View style={styles.metaRow}>
            <Clock size={16} color={palette.inkMuted} />
            <Text
              style={{
                color: palette.ink,
                fontSize: typography.size.sm,
                lineHeight: typography.lineHeight.sm,
                fontWeight: '500',
                fontVariant: ['tabular-nums'],
              }}
            >
              {timeRange}
            </Text>
          </View>

          {address ? (
            <View style={styles.metaRow}>
              <MapPin size={16} color={palette.inkMuted} />
              <Text
                style={{
                  flex: 1,
                  color: palette.inkMuted,
                  fontSize: typography.size.sm,
                  lineHeight: typography.lineHeight.sm,
                }}
              >
                {address}
              </Text>
            </View>
          ) : null}
        </View>

        {waitingCount > 0 && (
          <View
            style={[
              styles.waitingPill,
              {
                backgroundColor: palette.warningTint,
                borderRadius: radius.sm,
                paddingHorizontal: spacing[2] + 2,
                paddingVertical: spacing[1],
              },
            ]}
          >
            <UploadCloud size={14} color={palette.warning} />
            <Text
              style={{
                color: palette.warning,
                fontSize: typography.size.xs,
                lineHeight: typography.lineHeight.xs,
                fontWeight: '700',
              }}
            >
              {t('mobile.sync.waiting', { count: waitingCount })}
            </Text>
          </View>
        )}

        {conflictNotice ? (
          <View
            style={[
              styles.waitingPill,
              {
                backgroundColor: palette.dangerTint,
                borderRadius: radius.sm,
                paddingHorizontal: spacing[2] + 2,
                paddingVertical: spacing[1] + 2,
              },
            ]}
          >
            <Text
              style={{
                flex: 1,
                color: palette.danger,
                fontSize: typography.size.xs,
                lineHeight: typography.lineHeight.xs,
                fontWeight: '600',
              }}
            >
              {conflictNotice}
            </Text>
          </View>
        ) : null}
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  waitingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
  },
});
