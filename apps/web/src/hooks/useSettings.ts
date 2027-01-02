import { useQuery } from '@tanstack/react-query';
import { connectNative } from '../adapters/native-bridge';
import { createSettingsQuery } from '../services/settings-query';

// 컴포넌트 재마운트 시에도 같은 Bridge 연결과 조회 캐시 공유
const { client, options } = createSettingsQuery(connectNative);
export const queryClient = client;
export function useSettings() {
  const query = useQuery(options);
  return {
    settings: query.data?.settings,
    // 독립 웹 실행을 허용하되 내장 홈에서 통신 채널이 없으면 오류 표시
    failed:
      query.isError ||
      (!options.enabled &&
        location.origin === 'https://fitness-helper.invalid'),
  };
}
