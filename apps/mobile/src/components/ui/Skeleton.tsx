import { StyleSheet, View } from 'react-native';
import { useTheme } from '../../theme';
import { Card } from './Card';

export function Skeleton({ height = 18, width = '100%' }: { height?: number; width?: number | `${number}%` }) {
  const { palette, radius } = useTheme();
  return (
    <View
      style={{
        height,
        width,
        borderRadius: radius.sm,
        backgroundColor: palette.line,
        opacity: 0.55,
      }}
    />
  );
}

export function ListSkeleton({ rows = 3 }: { rows?: number }) {
  const { spacing } = useTheme();
  return (
    <View style={[styles.stack, { gap: spacing[3] }]}>
      {Array.from({ length: rows }).map((_, i) => (
        <Card key={i} style={{ gap: spacing[2] }}>
          <Skeleton height={22} width="65%" />
          <Skeleton height={16} width="85%" />
          <Skeleton height={16} width="45%" />
        </Card>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: {
    width: '100%',
  },
});
