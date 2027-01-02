import { tokens } from '@fitness/shared';
import { useColorScheme } from 'react-native';
import { useStore } from 'zustand';
import { settingsStore } from '../stores/settings-store';

export function usePalette() {
  const preference = useStore(
    settingsStore,
    (state) => state.settings?.theme ?? 'SYSTEM',
  );
  const system = useColorScheme();
  return preference === 'DARK' || (preference === 'SYSTEM' && system === 'dark')
    ? tokens.dark
    : tokens.light;
}
