import { useEffect, useState } from 'react';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';

import { fontAssets } from '@/theme/fonts';
import { ThemeProvider } from '@/theme/theme-provider';
import { defaultThemeId, getPersistedThemeId, type ThemeId } from '@/theme';

import '@/global.css';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(fontAssets);
  const [initialThemeId, setInitialThemeId] = useState<ThemeId | null>(null);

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

  const ready = (fontsLoaded || Boolean(fontError)) && initialThemeId !== null;

  useEffect(() => {
    if (ready) {
      SplashScreen.hideAsync();
    }
  }, [ready]);

  if (!ready) {
    return null;
  }

  return (
    <ThemeProvider initialThemeId={initialThemeId ?? undefined}>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="sessao/[id]" />
        <Stack.Screen name="amigo/[id]" />
        <Stack.Screen name="resumo/[id]" />
      </Stack>
    </ThemeProvider>
  );
}
