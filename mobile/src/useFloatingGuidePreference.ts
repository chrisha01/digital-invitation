import { useCallback, useEffect, useState } from 'react';
import { Alert } from 'react-native';
import * as SecureStore from 'expo-secure-store';

const KEY = 'gatherly.guide.floating.v1';

/** This preference controls the interface on this device. */
export function useFloatingGuidePreference() {
  const [enabled, setEnabled] = useState(true);
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    let active = true;
    void SecureStore.getItemAsync(KEY).then(value => {
      if (active) setEnabled(value !== 'off');
    }).catch(() => undefined).finally(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, []);
  const change = useCallback(async (value: boolean) => {
    setSaving(true);
    try {
      await SecureStore.setItemAsync(KEY, value ? 'on' : 'off');
      setEnabled(value);
      return true;
    } catch {
      Alert.alert('Could not save preference', 'Please try again.');
      return false;
    } finally { setSaving(false); }
  }, []);
  return { enabled, ready, saving, change };
}
