import { uuid } from 'expo';
import { digestStringAsync, CryptoDigestAlgorithm } from 'expo-crypto';

// 프로세스가 바뀌면 이전 performance.now 기준점과의 연속성을 가정하지 않도록 구분
const epoch = uuid.v4();
export const timerRuntime = {
  sample: () => ({
    wallMs: Date.now(),
    monoMs: Math.floor(performance.now()),
    epoch,
  }),
  uuid: () => uuid.v4(),
  // 같은 구간과 버전의 만료 콜백이 중복돼도 동일한 명령 ID 생성
  deadlineId: (intervalId: string, revision: number) =>
    uuid.v5(String(revision), intervalId),
  digest: (json: string) =>
    digestStringAsync(CryptoDigestAlgorithm.SHA256, json),
  schedule(callback: () => void, delay: number) {
    const id = setTimeout(callback, delay);
    return () => clearTimeout(id);
  },
};
