import { createStore } from 'zustand/vanilla';
import type { Settings } from '@fitness/shared';

export const settingsStore = createStore<{ settings: Settings | null }>(() => ({
  settings: null,
}));
