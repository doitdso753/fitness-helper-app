import { useEffect, useState } from 'react';
import type { TimerConfig } from '@fitness/shared';
import { prepareSettingsReader } from '../services/database-service';
import { plannedDurationMs } from '../services/timer-config-service';

export function useTimerDraft() {
  const [config, setConfig] = useState<TimerConfig>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    // 화면 종료 후 늦게 도착한 설정 조회 결과와 오류의 상태 반영 차단
    let active = true;
    prepareSettingsReader()
      .then((read) => read())
      .then((settings) => {
        if (active) setConfig(settings.quickTimer);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, []);
  return {
    config,
    setConfig,
    failed,
    plannedSeconds: config ? plannedDurationMs(config) / 1000 : null,
  };
}
