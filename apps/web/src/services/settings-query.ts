import { QueryClient, queryOptions } from '@tanstack/react-query';
import type { InitialData } from '@fitness/shared';
import type { CacheEventHandler } from '../types/bridge.ts';
import type { createBridge } from '../adapters/bridge-client.ts';

const key = ['settings'] as const;

export function createSettingsQuery(
  connect: (
    change: CacheEventHandler,
  ) => ReturnType<typeof createBridge> | undefined,
) {
  const client = new QueryClient();
  let first = true;
  let generation = 0;
  const bridge = connect((event) => {
    // 캐시에 이미 반영된 설정 버전의 중복·지연 알림은 재조회에서 제외
    if (
      event.event === 'SETTINGS_CHANGED' &&
      (client.getQueryData<InitialData>(key)?.settings.revision ?? -1) >=
        event.payload.revision
    )
      return;
    // 조회 중 설정 변경이나 초기화가 발생하면 이전 응답을 구분하도록 세대 번호 갱신
    generation++;
    if (event.event === 'DATA_RESET_COMPLETED') {
      // 비활성 캐시 제거 후 활성 조회도 초기 상태에서 다시 시작
      client.removeQueries({ type: 'inactive' });
      void client.resetQueries();
    } else {
      // 연속 알림으로 진행 중인 조회가 취소되지 않도록 응답 수신 후 재조회 여부 판단
      void client.invalidateQueries(
        { queryKey: key },
        { cancelRefetch: false },
      );
    }
  });
  const options = queryOptions({
    queryKey: key,
    enabled: !!bridge,
    // 오프라인에서도 로컬 Bridge 사용, 최초 재시도는 Bridge에서만 관리
    networkMode: 'always',
    retry: false,
    refetchOnWindowFocus: 'always',
    refetchOnReconnect: false,
    queryFn: async (context) => {
      if (!bridge) throw new Error('BRIDGE_UNAVAILABLE');
      // 최초 요청 중 들어온 변경 힌트가 응답으로 지워지는 상황 방지
      for (;;) {
        const before = generation;
        // 최초 연결 결과를 재사용하지 않도록 두 번째 조회부터 새 요청 전송
        const request = first ? bridge.start() : bridge.readSettings();
        first = false;
        const data = await request;
        // 초기화 등으로 취소된 조회가 늦게 끝나도 이전 작업의 재조회 차단
        if (context.signal.aborted) throw new Error('QUERY_CANCELLED');
        if (before === generation) return data;
      }
    },
  });
  return { client, options };
}
