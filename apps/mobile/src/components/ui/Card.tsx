import type { ReactNode } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import { useTheme } from '../../theme';

export function Card({
  children,
  accented = false,
  style,
}: {
  children: ReactNode;
  accented?: boolean;
  style?: ViewStyle;
}) {
  const { palette, radius, spacing, borders } = useTheme();

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: palette.surface,
          borderColor: accented ? palette.brandTeal : palette.line,
          borderWidth: accented ? 2 : borders.width,
          borderRadius: radius.md,
          padding: spacing[4],
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '100%',
  },
});
