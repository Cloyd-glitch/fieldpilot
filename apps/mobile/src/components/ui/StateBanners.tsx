import { StyleSheet, Text, View } from 'react-native';
import { AlertTriangle, Wifi, WifiOff } from 'lucide-react-native';
import { t } from '@fieldpilot/shared/i18n';
import { useTheme } from '../../theme';
import { Button } from './Button';

export function OfflineBadge({
  isOffline,
  pendingCount,
}: {
  isOffline: boolean;
  pendingCount: number;
}) {
  const { palette, radius, spacing, typography, borders } = useTheme();
  const fg = isOffline ? palette.warning : pendingCount > 0 ? palette.brandTeal : palette.success;
  const bg = isOffline ? palette.warningTint : pendingCount > 0 ? palette.tealTint : palette.successTint;

  return (
    <View
      style={[
        styles.badge,
        {
          backgroundColor: bg,
          borderColor: fg,
          borderWidth: borders.width,
          borderRadius: radius.full,
          paddingHorizontal: spacing[3],
          paddingVertical: spacing[1] + 2,
        },
      ]}
    >
      {isOffline ? <WifiOff size={14} color={fg} /> : <Wifi size={14} color={fg} />}
      <Text
        style={{
          color: fg,
          fontSize: typography.size.xs,
          fontWeight: '700',
        }}
      >
        {isOffline
          ? t('mobile.offline.badge')
          : pendingCount > 0
            ? t('mobile.sync.waiting', { count: pendingCount })
            : t('mobile.online.badge')}
      </Text>
    </View>
  );
}

export function OfflineBanner() {
  const { palette, radius, spacing, typography, borders } = useTheme();

  return (
    <View
      accessibilityLiveRegion="polite"
      style={[
        styles.banner,
        {
          backgroundColor: palette.warningTint,
          borderColor: palette.warning,
          borderWidth: borders.width,
          borderRadius: radius.md,
          padding: spacing[3],
        },
      ]}
    >
      <WifiOff size={18} color={palette.warning} />
      <Text
        style={{
          flex: 1,
          color: palette.warning,
          fontSize: typography.size.sm,
          lineHeight: typography.lineHeight.sm,
          fontWeight: '600',
        }}
      >
        {t('common.offline')}
      </Text>
    </View>
  );
}

export function ErrorBanner({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  const { palette, radius, spacing, typography, borders } = useTheme();

  return (
    <View
      accessibilityRole="alert"
      style={[
        styles.errorBox,
        {
          backgroundColor: palette.dangerTint,
          borderColor: palette.danger,
          borderWidth: borders.width,
          borderRadius: radius.md,
          padding: spacing[3],
          gap: spacing[2],
        },
      ]}
    >
      <View style={styles.bannerRow}>
        <AlertTriangle size={18} color={palette.danger} />
        <Text
          style={{
            flex: 1,
            color: palette.danger,
            fontSize: typography.size.sm,
            lineHeight: typography.lineHeight.sm,
            fontWeight: '600',
          }}
        >
          {message}
        </Text>
      </View>
      {onRetry && <Button variant="secondary" label={t('common.retry')} onPress={onRetry} />}
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  errorBox: {
    width: '100%',
  },
  bannerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
});
