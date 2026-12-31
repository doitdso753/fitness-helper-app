import { tokens } from '@fitness/shared';
import { Stack } from 'expo-router';
import { StatusBar, useColorScheme } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

export const unstable_settings = { anchor: 'index' };

export default function RootLayout() {
  const dark = useColorScheme() === 'dark';
  const colors = dark ? tokens.dark : tokens.light;
  return (
    <SafeAreaProvider>
      <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} />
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
    </SafeAreaProvider>
  );
}
