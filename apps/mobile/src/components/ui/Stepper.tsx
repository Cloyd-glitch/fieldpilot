import { StyleSheet, Text, View } from 'react-native';
import { Check, XCircle } from 'lucide-react-native';
import type { BookingStatus } from '@fieldpilot/shared';
import { t, type TranslationKey } from '@fieldpilot/shared/i18n';
import { useTheme } from '../../theme';

const STEPS: { status: BookingStatus; labelKey: TranslationKey }[] = [
  { status: 'draft', labelKey: 'status.draft' },
  { status: 'booked', labelKey: 'status.booked' },
  { status: 'assigned', labelKey: 'status.assigned' },
  { status: 'en_route', labelKey: 'status.en_route' },
  { status: 'in_progress', labelKey: 'status.in_progress' },
  { status: 'done', labelKey: 'status.done' },
];

export function Stepper({ status }: { status: BookingStatus }) {
  const { palette, stageTokens, mode, radius, spacing, typography, borders } = useTheme();

  if (status === 'cancelled') {
    const cancel = stageTokens.cancelled;
    return (
      <View
        style={[
          styles.cancelled,
          {
            backgroundColor: mode === 'dark' ? cancel.darkBg : cancel.bg,
            borderColor: palette.line,
            borderWidth: borders.width,
            borderRadius: radius.md,
            padding: spacing[3],
          },
        ]}
      >
        <XCircle size={18} color={mode === 'dark' ? cancel.darkColor : cancel.color} />
        <Text
          style={{
            color: mode === 'dark' ? cancel.darkColor : cancel.color,
            fontSize: typography.size.sm,
            fontWeight: '700',
          }}
        >
          {t('status.cancelled')}
        </Text>
      </View>
    );
  }

  const activeIdx = STEPS.findIndex((s) => s.status === status);

  return (
    <View style={[styles.grid, { gap: spacing[2] }]}>
      {STEPS.map((step, index) => {
        const isDone = index < activeIdx || status === 'done';
        const isCurrent = index === activeIdx && status !== 'done';

        return (
          <View
            key={step.status}
            style={[
              styles.stepBox,
              {
                borderRadius: radius.md,
                borderWidth: borders.width,
                borderColor: isCurrent ? palette.brandTeal : palette.line,
                backgroundColor: isCurrent ? palette.tealTint : palette.surface,
                paddingHorizontal: spacing[2] + 2,
                paddingVertical: spacing[2],
              },
            ]}
          >
            <View
              style={[
                styles.dot,
                {
                  backgroundColor: isCurrent
                    ? palette.brandTeal
                    : isDone
                      ? palette.success
                      : 'transparent',
                  borderColor: isCurrent || isDone ? 'transparent' : palette.lineControl,
                  borderWidth: isCurrent || isDone ? 0 : 1,
                },
              ]}
            >
              {isDone ? (
                <Check size={12} color={palette.onBrand} />
              ) : (
                <Text
                  style={{
                    color: isCurrent ? palette.onBrand : palette.inkMuted,
                    fontSize: 11,
                    fontWeight: '700',
                  }}
                >
                  {index + 1}
                </Text>
              )}
            </View>
            <Text
              numberOfLines={1}
              style={{
                flex: 1,
                color: isCurrent ? palette.brandTeal : isDone ? palette.ink : palette.inkMuted,
                fontSize: typography.size.xs,
                fontWeight: '600',
              }}
            >
              {t(step.labelKey)}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  cancelled: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  stepBox: {
    width: '48%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dot: {
    width: 20,
    height: 20,
    borderRadius: 9999,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
