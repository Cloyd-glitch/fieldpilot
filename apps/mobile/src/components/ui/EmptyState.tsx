import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../theme';
import { Card } from './Card';

export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon: ReactNode;
  title: string;
  body: string;
  action?: ReactNode;
}) {
  const { palette, spacing, typography } = useTheme();

  return (
    <Card style={{ alignItems: 'center', paddingVertical: spacing[8], gap: spacing[2] }}>
      <View
        style={[
          styles.iconCircle,
          { backgroundColor: palette.tealTint, marginBottom: spacing[2] },
        ]}
      >
        {icon}
      </View>
      <Text
        style={{
          color: palette.ink,
          fontSize: typography.size.lg,
          lineHeight: typography.lineHeight.lg,
          fontWeight: '700',
          textAlign: 'center',
        }}
      >
        {title}
      </Text>
      <Text
        style={{
          color: palette.inkMuted,
          fontSize: typography.size.sm,
          lineHeight: typography.lineHeight.sm,
          textAlign: 'center',
        }}
      >
        {body}
      </Text>
      {action ? <View style={{ marginTop: spacing[3], width: '100%' }}>{action}</View> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  iconCircle: {
    width: 48,
    height: 48,
    borderRadius: 9999,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
