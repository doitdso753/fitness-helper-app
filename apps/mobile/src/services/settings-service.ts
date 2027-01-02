import { cacheEventSchema, type Settings } from '@fitness/shared';
import { settingsStore } from '../stores/settings-store.ts';

// 지연 조회와 중복 저장 응답으로 인한 화면 상태 역행 방지
export function projectSettings(settings: Settings) {
  const current = settingsStore.getState().settings;
  if (current && current.revision >= settings.revision) return current;
  settingsStore.setState({ settings });
  return settings;
}

// Web에서 최신 설정을 다시 조회하도록 변경된 항목과 버전만 전달
export function settingsChanged(settings: Settings) {
  return cacheEventSchema.parse({
    version: 1,
    event: 'SETTINGS_CHANGED',
    payload: { entity: 'settings', revision: settings.revision },
  });
}
