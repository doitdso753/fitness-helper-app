import { usePalette } from '../src/hooks/usePalette';
import { tokens } from '@fitness/shared';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  useWindowDimensions,
  StyleSheet,
  Text,
  View,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView, type WebViewProps } from 'react-native-webview';
import { useBridge } from '../src/hooks/useBridge';
import { Button } from '../src/components/Controls';
import embedded from '../web-build/home.embedded.json';
import { embeddedHome, isHomeRequest } from '../src/navigation/web-home';

// 개발 빌드에서 명시적으로 설정한 경우에만 웹 개발 서버 사용
const developmentHome =
  __DEV__ && process.env.EXPO_PUBLIC_WEB_DEV === '1'
    ? 'http://127.0.0.1:5173/'
    : null;
const localSource = { html: embedded.html, baseUrl: embeddedHome };

export default function HomeScreen() {
  const { fontScale } = useWindowDimensions();
  const bridge = useBridge();
  const router = useRouter();
  const [home, setHome] = useState(developmentHome ?? embeddedHome);
  const [revision, setRevision] = useState(0);
  const [failed, setFailed] = useState(false);
  const local = home === embeddedHome;
  const colors = usePalette();
  // 개발 서버 오류 시 내장 홈으로 전환하고 내장 홈도 실패하면 재시도 화면 표시
  const showFailure = () => {
    bridge.reset();
    if (!local) setHome(embeddedHome);
    else setFailed(true);
  };

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.surface }]}>
      {!failed ? (
        <WebView<WebViewProps>
          key={home + revision}
          ref={bridge.ref}
          // Android WebView에서 시스템 글자 배율을 백분율로 반영
          textZoom={Math.round(fontScale * 100)}
          // 개발 서버에 네이티브 통신 채널이 노출되지 않도록 내장 홈에서만 연결
          onMessage={local ? bridge.onMessage : undefined}
          onLoad={({ nativeEvent }) => {
            if (local) void bridge.loaded(nativeEvent.url);
          }}
          source={local ? localSource : { uri: home }}
          style={{ backgroundColor: colors.surface }}
          // 허용되지 않은 URL의 외부 앱 실행을 막기 위해 모든 스킴을 앱에서 직접 검사
          originWhitelist={['*']}
          onShouldStartLoadWithRequest={(request) => {
            if (!isHomeRequest(home, request)) return false;
            // 새로고침 시 기준 URL로 네트워크 요청이 나가지 않도록 내장 HTML로 WebView 재생성
            if (local && request.navigationType === 'reload') {
              bridge.reset();
              setRevision((value) => value + 1);
              return false;
            }
            return true;
          }}
          onOpenWindow={() => {}}
          javaScriptCanOpenWindowsAutomatically={false}
          allowFileAccess={false}
          allowFileAccessFromFileURLs={false}
          allowUniversalAccessFromFileURLs={false}
          mixedContentMode="never"
          domStorageEnabled={false}
          onLoadStart={({ nativeEvent }) => {
            bridge.reset();
            if (!isHomeRequest(home, nativeEvent)) showFailure();
          }}
          allowsBackForwardNavigationGestures={false}
          onError={showFailure}
          onHttpError={showFailure}
          onContentProcessDidTerminate={showFailure}
          onRenderProcessGone={showFailure}
        />
      ) : (
        <ScrollView contentContainerStyle={styles.fallback}>
          <Text
            accessibilityRole="header"
            style={[styles.title, { color: colors.text }]}
          >
            Fitness Helper
          </Text>

          <Text accessibilityRole="alert" style={{ color: colors.text }}>
            홈을 불러오지 못했습니다.
          </Text>
          <Button label="다시 시도" onPress={() => setFailed(false)} />
        </ScrollView>
      )}
      {__DEV__ && (
        <View style={styles.action}>
          <Button
            label="타이머 열기"
            onPress={() => router.navigate('/timer')}
          />
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  fallback: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: tokens.space,
    padding: tokens.space,
  },
  title: {
    fontSize: tokens.titleSize,
    fontWeight: '700',
    textAlign: 'center',
  },
  action: { padding: tokens.space },
});
