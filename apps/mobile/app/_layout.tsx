import { useTimerLifecycle } from '../src/hooks/useCountdown';
import { usePalette } from '../src/hooks/usePalette';
import { tokens } from '@fitness/shared';
import { Stack } from 'expo-router';
import { ActivityIndicator, StatusBar, Text, ScrollView } from 'react-native';
import { Button } from '../src/components/Controls';
import { useDatabase } from '../src/hooks/useDatabase';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

export const unstable_settings = { anchor: 'index' };

export default function RootLayout() {
  const { state, retry } = useDatabase();
  useTimerLifecycle(state === 'ready');
  const colors = usePalette();
  return (
    <SafeAreaProvider>
      <StatusBar
        barStyle={colors === tokens.dark ? 'light-content' : 'dark-content'}
      />
      {state === 'loading' ? (
        <ActivityIndicator
          style={{ flex: 1, backgroundColor: colors.surface }}
          accessibilityLabel="저장소 준비 중"
        />
      ) : state !== 'ready' ? (
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.surface }}>
          <ScrollView
            contentContainerStyle={{
              flexGrow: 1,
              backgroundColor: colors.surface,
              justifyContent: 'center',
              padding: tokens.space,
              gap: tokens.space,
            }}
          >
            <Text accessibilityRole="alert" style={{ color: colors.text }}>
              {state === 'preserve'
                ? '기존 데이터를 보존하려면 별도의 데이터 이행이 필요합니다.'
                : state === 'newer'
                  ? '더 최신 버전에서 저장한 데이터입니다. 앱을 업데이트해 주세요.'
                  : '저장소를 준비하지 못했습니다. 다시 시도해 주세요.'}
            </Text>
            <Button label="다시 시도" onPress={retry} />
          </ScrollView>
        </SafeAreaView>
      ) : (
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: colors.surface },
            headerTintColor: colors.text,
            contentStyle: { backgroundColor: colors.surface },
          }}
        >
          <Stack.Screen
            name="index"
            options={{ title: '홈', headerShown: false }}
          />
          <Stack.Screen
            name="timer"
            options={{ title: '타이머', headerBackTitle: '홈' }}
          />
        </Stack>
      )}
    </SafeAreaProvider>
  );
}
