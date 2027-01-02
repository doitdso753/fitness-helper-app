import { useEffect, useState, useRef } from 'react';
import { Alert, AppState } from 'react-native';
import type { TimerConfig } from '@fitness/shared';
import { nativeTimer } from '../services/native-timer';
import type { ActiveTimer } from '../types/timer';

// 타이머 화면을 벗어나도 앱 복귀 시 만료된 구간을 반영하도록 루트에서 구독
export function useTimerLifecycle(ready: boolean) {
  useEffect(() => {
    if (!ready) return;
    function refresh() {
      void nativeTimer().then((service) =>
        service.refresh().catch(() => service.store.setState({ failed: true })),
      );
    }
    refresh();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => subscription.remove();
  }, [ready]);
}

export function useCountdown() {
  const [timer, setTimer] = useState<ActiveTimer | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  useEffect(() => {
    let live = true;
    let dispose: (() => void) | undefined;
    void nativeTimer()
      .then((service) => {
        if (!live) return;
        let tick: ReturnType<typeof setInterval> | undefined;
        function render() {
          const { timer, failed } = service.store.getState();
          setTimer(timer);
          setFailed(failed);
          clearInterval(tick);
          if (!timer) return;
          // 만료 전 0초 표시를 막기 위해 잔여 초를 올림하고 정지·대기 중에는 한 번만 표시
          const update = () =>
            setSeconds(Math.ceil(service.remaining(timer) / 1000));
          update();
          if (timer.deadlineMs !== null) tick = setInterval(update, 200);
        }
        const unsubscribe = service.store.subscribe(render);
        dispose = () => {
          unsubscribe();
          clearInterval(tick);
        };
        render();
        return service.refresh();
      })
      .catch(() => {
        if (live) setFailed(true);
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
      dispose?.();
    };
  }, []);

  // 버튼 비활성화가 화면에 반영되기 전 연속 입력도 즉시 차단
  async function run(action: () => Promise<unknown>) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (e) {
      const code = e instanceof Error ? e.message : '';
      setError(
        code === 'CONFLICT'
          ? '타이머 상태가 변경됐습니다. 다시 확인해 주세요.'
          : code === 'ACTIVE_SESSION_EXISTS'
            ? '진행 중인 타이머로 돌아왔습니다.'
            : '저장하지 못했습니다. 다시 시도해 주세요.',
      );
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  // 확인 중 구간이 바뀌면 종료를 거부할 수 있도록 대화상자를 열 때의 세션 상태 전달
  function confirmFinish() {
    if (!timer || locked.current) return;
    Alert.alert(
      '타이머를 종료할까요?',
      '종료하면 현재 타이머를 이어서 실행할 수 없습니다.',
      [
        { text: '계속하기', style: 'cancel' },
        {
          text: '종료',
          style: 'destructive',
          onPress: () =>
            void run(async () => (await nativeTimer()).finish(timer)),
        },
      ],
    );
  }
  return {
    timer,
    seconds,
    loading,
    failed,
    busy,
    error,
    confirmFinish,
    togglePause: () => {
      if (!timer) return;
      void run(async () => {
        const service = await nativeTimer();
        return timer.pausedRemainingMs === null
          ? service.pause(timer)
          : service.resume(timer);
      });
    },
    retry: () => void run(async () => (await nativeTimer()).refresh()),
    start: (config: TimerConfig) =>
      void run(async () => (await nativeTimer()).start(config)),
  };
}
