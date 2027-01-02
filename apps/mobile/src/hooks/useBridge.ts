import { appReady, type Settings } from '@fitness/shared';
import { useStore } from 'zustand';
import { settingsStore } from '../stores/settings-store';
import { settingsChanged } from '../services/settings-service';
import { useEffect, useRef } from 'react';
import type {
  WebView,
  WebViewProps,
  WebViewMessageEvent,
} from 'react-native-webview';
import { dispatchBridge } from '../services/bridge-service';
import { prepareSettingsReader } from '../services/database-service';
import { embeddedHome, isHomeRequest } from '../navigation/web-home';

type Reader = () => Promise<Settings>;

export function useBridge(
  prepare: () => Promise<Reader> = prepareSettingsReader,
) {
  const theme = useStore(settingsStore, (state) => state.settings?.theme);
  const ref = useRef<WebView<WebViewProps>>(null);
  const active = useRef<{ read: Reader | null } | null>(null);
  useEffect(
    () =>
      settingsStore.subscribe(({ settings }, previous) => {
        // 초기 조회를 제외하고 준비된 내장 문서에만 변경 힌트 전달
        if (settings && previous.settings && active.current?.read)
          ref.current?.postMessage(JSON.stringify(settingsChanged(settings)));
      }),
    [],
  );
  function reset() {
    active.current = null;
  }
  async function loaded(url: string) {
    if (!isHomeRequest(embeddedHome, { url }) || active.current) return;
    // 새로고침 전후의 비동기 준비 작업을 구분하기 위해 문서별 객체 생성
    const document: { read: Reader | null } = { read: null };
    active.current = document;
    try {
      document.read = await prepare();
      // 설정 조회 준비가 끝난 문서가 여전히 활성 상태일 때만 APP_READY 전송
      if (active.current === document)
        ref.current?.postMessage(JSON.stringify(appReady));
    } catch {
      // 이전 문서의 준비 실패가 새 문서의 연결을 해제하지 않도록 제한
      if (active.current === document) reset();
    }
  }
  async function onMessage({ nativeEvent }: WebViewMessageEvent) {
    const document = active.current;
    // Android 채널은 전체 문서 URL 대신 슬래시 없는 출처만 전달
    const url =
      nativeEvent.url === embeddedHome.slice(0, -1)
        ? embeddedHome
        : nativeEvent.url;
    const reply = await dispatchBridge(
      { url, data: nativeEvent.data },
      document?.read ?? null,
    );
    // 이동·새로고침 전 시작된 조회 결과가 새 문서로 전달되는 상황 차단
    if (reply && document === active.current) ref.current?.postMessage(reply);
  }
  return { theme, ref, reset, loaded, onMessage };
}
