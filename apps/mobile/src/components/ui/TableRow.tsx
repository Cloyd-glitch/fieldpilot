import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../theme';

export function TableRow({
  label,
  value,
  trailing,
}: {
  label: string;
  value: string;
  trailing?: ReactNode;
}) {
  const { palette, spacing, typography, borders } = useTheme();

  return (
    <View
      style={[
        styles.row,
        {
          minHeight: spacing[12],
          borderBottomWidth: borders.width,
          borderBottomColor: palette.line,
          paddingVertical: spacing[2],
        },
      ]}
    >
      <View style={{ flex: 1 }}>
        <Text
          style={{
            color: palette.inkMuted,
            fontSize: typography.size.xs,
            lineHeight: typography.lineHeight.xs,
          }}
        >
          {label}
        </Text>
        <Text
          style={{
            color: palette.ink,
            fontSize: typography.size.base,
            lineHeight: typography.lineHeight.base,
            fontWeight: '500',
          }}
        >
          {value}
        </Text>
      </View>
      {trailing}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
});
