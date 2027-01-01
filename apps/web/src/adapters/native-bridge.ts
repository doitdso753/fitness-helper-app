import { createBridge } from './bridge-client';
import type { InitialData } from '@fitness/shared';

declare global {
  interface Window {
    ReactNativeWebView?: { postMessage: (data: string) => void };
  }
}

export function connectNative(
  apply: (data: InitialData) => void,
  fail: () => void,
) {
  const port = window.ReactNativeWebView;
  // 독립 웹 실행은 허용하고 내장 홈에서만 통신 채널 누락을 오류로 처리
  if (!port) {
    if (location.origin === 'https://fitness-helper.invalid') fail();
    return;
  }
  const client = createBridge((raw) => port.postMessage(raw));
  // iOS의 window 이벤트와 Android의 document 이벤트를 캡처 단계에서 한 번만 처리
  function listener(event: MessageEvent<unknown>) {
    if (event.source === null) client.receive(event.data);
  }
  window.addEventListener('message', listener, true);
  let active = true;
  // 페이지 이탈 후 응답 처리를 막기 위해 수신 리스너와 대기 요청 정리
  window.addEventListener(
    'pagehide',
    () => {
      active = false;
      window.removeEventListener('message', listener, true);
      client.dispose();
    },
    { once: true },
  );
  client.start().then(
    (data) => {
      if (active) apply(data);
    },
    () => {
      if (active) fail();
    },
  );
}
