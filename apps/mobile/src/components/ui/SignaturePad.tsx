import { useMemo, useRef, useState } from 'react';
import { PanResponder, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { t } from '@fieldpilot/shared/i18n';
import { useTheme } from '../../theme';
import { Button } from './Button';

export type StrokePoint = { x: number; y: number };

function pointsToSvgPath(points: StrokePoint[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) {
    const p = points[0];
    return `M ${p.x.toFixed(1)} ${p.y.toFixed(1)} L ${(p.x + 0.5).toFixed(1)} ${(p.y + 0.5).toFixed(1)}`;
  }
  return points
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
}

export function SignaturePad({
  onSave,
  saving = false,
}: {
  onSave: (payload: { width: number; height: number; strokes: StrokePoint[][] }) => void;
  saving?: boolean;
}) {
  const { palette, radius, spacing, typography, borders } = useTheme();
  const [strokes, setStrokes] = useState<StrokePoint[][]>([]);
  const activeStrokeRef = useRef<StrokePoint[]>([]);
  const sizeRef = useRef({ width: 320, height: 180 });

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (evt) => {
          const { locationX, locationY } = evt.nativeEvent;
          const pt = {
            x: Math.max(0, Math.min(sizeRef.current.width, locationX)),
            y: Math.max(0, Math.min(sizeRef.current.height, locationY)),
          };
          activeStrokeRef.current = [pt];
          setStrokes((prev) => [...prev, [pt]]);
        },
        onPanResponderMove: (evt) => {
          const { locationX, locationY } = evt.nativeEvent;
          const pt = {
            x: Math.max(0, Math.min(sizeRef.current.width, locationX)),
            y: Math.max(0, Math.min(sizeRef.current.height, locationY)),
          };
          activeStrokeRef.current = [...activeStrokeRef.current, pt];
          const updated = activeStrokeRef.current;
          setStrokes((prev) => [...prev.slice(0, -1), updated]);
        },
        onPanResponderRelease: () => {
          activeStrokeRef.current = [];
        },
      }),
    [],
  );

  function handleLayout(e: LayoutChangeEvent) {
    const { width, height } = e.nativeEvent.layout;
    if (width > 0 && height > 0) {
      sizeRef.current = { width, height };
    }
  }

  return (
    <View style={{ gap: spacing[2] }}>
      <Text
        style={{
          color: palette.inkMuted,
          fontSize: typography.size.sm,
          lineHeight: typography.lineHeight.sm,
        }}
      >
        {t('mobile.detail.signaturePrompt')}
      </Text>

      <View
        onLayout={handleLayout}
        {...panResponder.panHandlers}
        style={[
          styles.canvas,
          {
            backgroundColor: palette.surface,
            borderColor: palette.lineControl,
            borderWidth: borders.width,
            borderRadius: radius.md,
          },
        ]}
      >
        <Svg width="100%" height="100%">
          {strokes.map((stroke, idx) => (
            <Path
              key={idx}
              d={pointsToSvgPath(stroke)}
              stroke={palette.ink}
              strokeWidth={3}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          ))}
        </Svg>
      </View>

      <View style={[styles.actions, { gap: spacing[2] }]}>
        <Button
          variant="secondary"
          label={t('mobile.detail.clearSignature')}
          disabled={strokes.length === 0 || saving}
          onPress={() => setStrokes([])}
          style={{ flex: 1 }}
        />
        <Button
          variant="primary"
          label={t('mobile.detail.saveSignature')}
          disabled={strokes.length === 0}
          loading={saving}
          onPress={() =>
            onSave({
              width: Math.round(sizeRef.current.width),
              height: Math.round(sizeRef.current.height),
              strokes,
            })
          }
          style={{ flex: 1 }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  canvas: {
    width: '100%',
    height: 180,
    overflow: 'hidden',
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
});
