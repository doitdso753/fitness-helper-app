import { tokens } from '@fitness/shared';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View, useColorScheme } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { Button } from '../src/components/Controls';
import { isHomeRequest } from '../src/navigation/web-home';

const developmentHome = __DEV__ ? 'http://127.0.0.1:5173/' : null;

export default function HomeScreen() {
  const router = useRouter();
  const [failed, setFailed] = useState(false);
  const colors = useColorScheme() === 'dark' ? tokens.dark : tokens.light;
  const showFailure = () => setFailed(true);

  return (
    <SafeAreaView style={styles.screen}>
      {developmentHome && !failed ? (
        <WebView
          source={{ uri: developmentHome }}
          style={{ backgroundColor: colors.surface }}
          // Handle every scheme here. WebView otherwise forwards unmatched URLs to the OS.
          originWhitelist={['*']}
          onShouldStartLoadWithRequest={(request) =>
            isHomeRequest(developmentHome, request)
          }
          onOpenWindow={() => {}}
          javaScriptCanOpenWindowsAutomatically={false}
          allowFileAccess={false}
          allowsBackForwardNavigationGestures={false}
          onError={showFailure}
          onHttpError={showFailure}
          onContentProcessDidTerminate={showFailure}
          onRenderProcessGone={showFailure}
        />
      ) : (
        <View style={styles.fallback}>
          <Text
            accessibilityRole="header"
            style={[styles.title, { color: colors.text }]}
          >
            Fitness Helper
          </Text>
          {failed && (
            <>
              <Text accessibilityRole="alert" style={{ color: colors.text }}>
                홈을 불러오지 못했습니다.
              </Text>
              <Button label="다시 시도" onPress={() => setFailed(false)} />
            </>
          )}
        </View>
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
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: tokens.space,
    padding: tokens.space,
  },
  title: {
    fontSize: tokens.fontSize * 2,
    fontWeight: '700',
    textAlign: 'center',
  },
  action: { padding: tokens.space },
});
