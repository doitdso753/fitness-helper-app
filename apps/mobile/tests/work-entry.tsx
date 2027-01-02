import { registerRootComponent } from 'expo';
import { useState } from 'react';
import { useWindowDimensions, ScrollView, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { WebView, type WebViewProps } from 'react-native-webview';
import { tokens } from '@fitness/shared';
import { useTimerDraft } from '../src/hooks/useTimerDraft';
import { useBridge } from '../src/hooks/useBridge';
import { usePalette } from '../src/hooks/usePalette';
import { TimerTimeForm } from '../src/components/TimerTimeForm';
import { embeddedHome, isHomeRequest } from '../src/navigation/web-home';
import probe from '../web-build/work.embedded.json';

const source = { html: probe.html, baseUrl: embeddedHome };
function Trial() {
  const colors = usePalette();
  const { fontScale } = useWindowDimensions();
  const bridge = useBridge();
  const { config } = useTimerDraft();
  // 저장된 설정을 바꾸지 않고 두 폼의 적용 결과를 비교하도록 밀리초 또는 OFF 표시
  const [result, setResult] = useState('Native');
  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.surface }}>
        <ScrollView
          style={{ flex: 1 }}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: tokens.space }}
        >
          <Text style={{ color: colors.text }}>{result}</Text>
          {config && (
            <TimerTimeForm
              config={config}
              onApply={(next) =>
                setResult(
                  'Native ' +
                    (next.workDurationMs ?? 'OFF') +
                    ' / ' +
                    (next.restDurationMs ?? 'OFF'),
                )
              }
            />
          )}
        </ScrollView>
        <View style={{ height: 1, backgroundColor: colors.muted }} />
        <WebView<WebViewProps>
          ref={bridge.ref}
          textZoom={Math.round(fontScale * 100)}
          source={source}
          onMessage={bridge.onMessage}
          onLoadStart={bridge.reset}
          onLoad={({ nativeEvent }) => void bridge.loaded(nativeEvent.url)}
          originWhitelist={['*']}
          onShouldStartLoadWithRequest={(r) => isHomeRequest(embeddedHome, r)}
          domStorageEnabled={false}
        />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
registerRootComponent(Trial);
