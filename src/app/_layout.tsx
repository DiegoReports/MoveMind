import { useEffect, useState } from 'react';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useAuthSession } from '@/features/auth/use-auth-session';
import {
  DEFAULT_SESSION_SETTINGS,
  getPersistedSessionSettings,
  type SessionSettings,
} from '@/features/session/session-settings-storage';
import { SessionSettingsProvider } from '@/features/session/session-settings-provider';
import { fontAssets } from '@/theme/fonts';
import { ThemeProvider } from '@/theme/theme-provider';
import { defaultThemeId, getPersistedThemeId, type ThemeId } from '@/theme';

import '@/global.css';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(fontAssets);
  const [initialThemeId, setInitialThemeId] = useState<ThemeId | null>(null);
  const [initialSessionSettings, setInitialSessionSettings] = useState<SessionSettings | null>(
    null,
  );
  const { session } = useAuthSession();

  useEffect(() => {
    let cancelled = false;
    getPersistedThemeId().then((stored) => {
      if (!cancelled) {
        setInitialThemeId(stored ?? defaultThemeId);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    getPersistedSessionSettings().then((stored) => {
      if (!cancelled) {
        setInitialSessionSettings(stored ?? DEFAULT_SESSION_SETTINGS);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const ready =
    (fontsLoaded || Boolean(fontError)) &&
    initialThemeId !== null &&
    initialSessionSettings !== null &&
    session !== undefined;

  useEffect(() => {
    if (ready) {
      SplashScreen.hideAsync();
    }
  }, [ready]);

  if (!ready) {
    return null;
  }

  return (
    <SafeAreaProvider>
      <ThemeProvider initialThemeId={initialThemeId ?? undefined}>
        <SessionSettingsProvider initialSettings={initialSessionSettings ?? undefined}>
          <Stack screenOptions={{ headerShown: false }}>
            <Stack.Protected guard={session !== null}>
              <Stack.Screen name="(tabs)" />
              <Stack.Screen name="sessao/[id]" />
              <Stack.Screen name="amigo/[id]" />
              <Stack.Screen name="resumo/[id]" />
              <Stack.Screen name="configuracoes" />
            </Stack.Protected>
            <Stack.Protected guard={session === null}>
              <Stack.Screen name="login" />
            </Stack.Protected>
          </Stack>
        </SessionSettingsProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
