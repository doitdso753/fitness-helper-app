import type { Settings, UpdatePayload } from '@fitness/shared';

export type SettingsReader = () => Promise<Settings>;
export type SettingsUpdater = (payload: UpdatePayload) => Promise<Settings>;
