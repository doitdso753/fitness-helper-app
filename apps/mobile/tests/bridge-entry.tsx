import { registerRootComponent } from 'expo';
import { openDatabaseAsync } from 'expo-sqlite';
import { randomUUID } from 'expo-crypto';
import { View } from 'react-native';
import { WebView, type WebViewProps } from 'react-native-webview';
import { useBridge } from '../src/hooks/useBridge';
import { embeddedHome, isHomeRequest } from '../src/navigation/web-home';
import { readSettings } from '../src/database/repositories/bridge-repository';
import { migrate } from '../src/database/repositories/migration-repository';
import migration from '../src/database/migrations/001.generated.json';
import probe from '../web-build/probe.embedded.json';

async function prepare(late: boolean) {
  // 웹의 첫 조회가 DB 준비보다 먼저 도착하도록 초기화를 지연해 BUSY 응답 유도
  if (!late) await new Promise((resolve) => setTimeout(resolve, 850));
  const db = await openDatabaseAsync(
    late ? 'tc-m0-10-late.db' : 'tc-m0-10-busy.db',
    { useNewConnection: true },
  );
  await migrate(db, migration, randomUUID);
  return () => readSettings(db);
}
function Trial({ late }: { late: boolean }) {
  const bridge = useBridge(() => prepare(late));
  return (
    <WebView<WebViewProps>
      ref={bridge.ref}
      onMessage={bridge.onMessage}
      onLoadStart={bridge.reset}
      onLoad={({ nativeEvent }) => void bridge.loaded(nativeEvent.url)}
      originWhitelist={['*']}
      onShouldStartLoadWithRequest={(request) =>
        isHomeRequest(embeddedHome, request)
      }
      source={{
        html: late
          ? probe.html.replace('<body>', '<body id="late">')
          : probe.html,
        baseUrl: embeddedHome,
      }}
    />
  );
}
function Probe() {
  return (
    <View style={{ flex: 1, paddingVertical: 70, backgroundColor: 'white' }}>
      <Trial late={false} />
      <Trial late />
    </View>
  );
}
registerRootComponent(Probe);
