import { useEffect, useRef, useState } from 'react';
import { AppState, Text, View } from 'react-native';
import * as Location from 'expo-location';
import { t } from '@fieldpilot/shared/i18n';
import { mobileApi } from '../api';
import { useTheme } from '../theme';
import { Button } from './ui';

export function LocationSharing({ token, bookingId }: { token: string; bookingId: string }) {
  const { palette } = useTheme();
  const [enabled, setEnabled] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [requesting, setRequesting] = useState(false);
  const previousCleanup = useRef<Promise<void>>(Promise.resolve());

  async function toggleSharing() {
    setMessage(null);
    if (enabled) { setEnabled(false); return; }
    setRequesting(true);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) { setMessage(t('live.permission')); return; }
      setEnabled(true);
    } catch {
      setMessage(t('live.locationError'));
    } finally { setRequesting(false); }
  }

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    let subscription: Location.LocationSubscription | undefined;
    let writes = Promise.resolve();
    let lastSent = 0;
    const stop = () => setEnabled(false);
    const appState = AppState.addEventListener('change', (state) => {
      if (state !== 'active') stop();
    });
    void (async () => {
      try {
        await previousCleanup.current;
        if (!active) return;
        const watch = await Location.watchPositionAsync({
          accuracy: Location.Accuracy.Balanced, timeInterval: 15000, distanceInterval: 20,
        }, ({ coords }) => {
          if (!active || Date.now() - lastSent < 15000) return;
          lastSent = Date.now();
          writes = writes.then(async () => {
            if (active) await mobileApi.shareLocation(token, bookingId, {
              latitude: coords.latitude, longitude: coords.longitude,
            });
          }).catch(() => { if (active) setMessage(t('live.locationError')); });
        }, () => { if (active) { setMessage(t('live.locationError')); stop(); } });
        if (active) subscription = watch;
        else watch.remove();
      } catch {
        if (active) { setMessage(t('live.locationError')); stop(); }
      }
    })();
    return () => {
      active = false;
      subscription?.remove();
      appState.remove();
      // Finish any in-flight write before requesting removal.
      previousCleanup.current = writes.then(() => mobileApi.clearLocation(token, bookingId))
        .then(() => {}).catch(() => {});
    };
  }, [enabled, token, bookingId]);

  return <View style={{ gap: 8 }}>
    <Text style={{ color: palette.inkMuted }}>{t('live.locationNote')}</Text>
    {message && <Text accessibilityRole="alert" style={{ color: palette.danger }}>{message}</Text>}
    <Button variant="secondary" label={enabled ? t('live.stop') : t('live.share')}
      disabled={requesting} onPress={() => void toggleSharing()} />
  </View>;
}
