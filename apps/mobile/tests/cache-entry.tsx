import { tokens } from '@fitness/shared';
import { registerRootComponent } from 'expo';
import { openDatabaseAsync } from 'expo-sqlite';
import { randomUUID } from 'expo-crypto';
import { useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { WebView, type WebViewProps } from 'react-native-webview';
import { useBridge } from '../src/hooks/useBridge';
import { embeddedHome, isHomeRequest } from '../src/navigation/web-home';
import { settingsStore } from '../src/stores/settings-store';
import { readSettings } from '../src/database/repositories/bridge-repository';
import { migrate } from '../src/database/repositories/migration-repository';
import {
  projectSettings,
  settingsChanged,
} from '../src/services/settings-service';
import migration from '../src/database/migrations/001.generated.json';
import home from '../web-build/home.embedded.json';

const source = { html: home.html, baseUrl: embeddedHome };
const dbReady = (async () => {
  const db = await openDatabaseAsync('tc-m0-13-' + randomUUID() + '.db');
  await migrate(db, migration, randomUUID);
  return db;
})();
async function prepare() {
  const db = await dbReady;
  return async () => projectSettings(await readSettings(db));
}
// 실제 내장 홈의 테마와 저장소 개수만 시험 화면에 보고
const inspect = (expected: string) => `(async()=>{
 const surface=()=>document.documentElement.style.getPropertyValue('--surface');
 for(let i=0;i<80&&surface()!==${JSON.stringify(expected)};i++) await new Promise(resolve=>setTimeout(resolve,100));
 let local='disabled',session='disabled',idb='disabled';
 try{local=localStorage.length}catch{}
 try{session=sessionStorage.length}catch{}
 try{idb=(await indexedDB.databases()).length}catch{}
 window.ReactNativeWebView.postMessage('probe '+document.documentElement.style.getPropertyValue('--surface')+ ' storage '+[local,session,idb].join('/'));
})();true;`;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
function Probe() {
  const bridge = useBridge(prepare);
  const [view, setView] = useState(0);
  const [log, setLog] = useState('TC-M0-13-01');
  const count = useRef(0);
  const started = useRef(false);
  const report = (s: string) => setLog((prev) => prev + '\n' + s);
  const receive = useRef<((message: string) => void) | null>(null);
  async function verify(expected: string) {
    const result = await new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('probe timeout')), 12000);
      receive.current = (message) => {
        clearTimeout(timer);
        resolve(message);
      };
      bridge.ref.current?.injectJavaScript(inspect(expected));
    });
    report(result);
    if (!result.startsWith('probe ' + expected + ' '))
      throw new Error('theme mismatch');
  }
  async function run() {
    const db = await dbReady;
    async function save(theme: string) {
      await db.runAsync(
        'UPDATE app_settings SET theme=?,revision=revision+1 WHERE deleted_at IS NULL',
        theme,
      );
      return projectSettings(await readSettings(db));
    }
    await wait(1500);
    const dark = await save('DARK');
    bridge.ref.current?.postMessage(JSON.stringify(settingsChanged(dark)));
    await verify(tokens.dark.surface);
    await wait(1200);
    // 문서 연결 해제로 두 번째 커밋 이벤트 유실 재현
    bridge.reset();
    await save('LIGHT');
    report('reopen / GET attempts ' + count.current);
    setView(1);
    await wait(3500);
    await verify(tokens.light.surface);
    const before = count.current;
    await wait(4200);
    report(
      'idle 4.2s: ' + (count.current - before) + ' / total ' + count.current,
    );
  }
  return (
    <View style={{ flex: 1, paddingVertical: 75, backgroundColor: 'white' }}>
      <Text style={{ color: 'black' }}>{log}</Text>
      <WebView<WebViewProps>
        key={view}
        ref={bridge.ref}
        source={source}
        domStorageEnabled={false}
        originWhitelist={['*']}
        onShouldStartLoadWithRequest={(r) => isHomeRequest(embeddedHome, r)}
        onLoadStart={bridge.reset}
        onLoad={({ nativeEvent }) => void bridge.loaded(nativeEvent.url)}
        onMessage={(e) => {
          if (e.nativeEvent.data.startsWith('probe ')) {
            receive.current?.(e.nativeEvent.data);
            return;
          }
          count.current++;
          void bridge.onMessage(e).then(() => {
            if (!started.current && settingsStore.getState().settings) {
              started.current = true;
              void run().catch(() => report('failed'));
            }
          });
        }}
      />
    </View>
  );
}
registerRootComponent(Probe);
