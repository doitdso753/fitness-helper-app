import { createBridge } from './bridge-client';
import type { CacheEvent } from '@fitness/shared';

declare global {
  interface Window {
    ReactNativeWebView?: { postMessage: (data: string) => void };
  }
}

export function connectNative(onChange: (event: CacheEvent) => void) {
  const port = window.ReactNativeWebView;
  // 독립 웹 실행은 허용하고 내장 홈에서만 통신 채널 누락을 오류로 처리
  if (!port) return;
  const client = createBridge(
    (raw) => port.postMessage(raw),
    undefined,
    onChange,
  );
  // iOS의 window 이벤트와 Android의 document 이벤트를 캡처 단계에서 한 번만 처리
  function listener(event: MessageEvent<unknown>) {
    if (event.source === null) client.receive(event.data);
  }
  window.addEventListener('message', listener, true);

  // 페이지 이탈 후 응답 처리를 막기 위해 수신 리스너와 대기 요청 정리
  window.addEventListener(
    'pagehide',
    () => {
      window.removeEventListener('message', listener, true);
      client.dispose();
    },
    { once: true },
  );
  return client;
}
