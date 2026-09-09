import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ShadowBox } from '@/components/shadow-box';
import { useTheme } from '@/theme';
import type { ThemeId } from '@/theme';

// Smoke test das T005 (fontes) + T007 (ThemeProvider/useTheme, troca em runtime) + T008
// (ShadowBox). A tela definitiva de Início (com os tokens completos) entra na T026.
export default function InicioScreen() {
  const { theme, themeId, setThemeId } = useTheme();
  const otherThemeId: ThemeId = themeId === 'minimalista' ? 'esportivo' : 'minimalista';

  return (
    <View
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        gap: theme.spacing.md,
        backgroundColor: theme.colors.background,
      }}
    >
      <Text
        style={{
          fontFamily: theme.typography.fontFamily.display.regular,
          fontSize: theme.typography.scale.display.fontSize,
          color: theme.colors.ink,
        }}
      >
        {theme.name}
      </Text>
      <Text
        style={{
          fontFamily: theme.typography.fontFamily.ui.semibold,
          fontSize: theme.typography.scale.h3.fontSize,
          color: theme.colors.primary,
        }}
      >
        Início — cor primária
      </Text>
      <Text
        style={{
          fontFamily: theme.typography.fontFamily.body.regular,
          fontSize: theme.typography.scale.body.fontSize,
          color: theme.colors.inkMuted,
        }}
      >
        Texto de apoio (Manrope/Barlow) · ícones: {theme.icons.style}
      </Text>
      <ShadowBox
        shadowKey="md"
        style={{
          backgroundColor: theme.colors.surface,
          paddingVertical: theme.spacing.md,
          paddingHorizontal: theme.spacing.lg,
          borderWidth: theme.shadows.md.radius === 0 ? 2 : StyleSheet.hairlineWidth,
          borderColor: theme.colors.border,
        }}
      >
        <Text
          style={{
            fontFamily: theme.typography.fontFamily.ui.medium,
            color: theme.colors.ink,
          }}
        >
          ShadowBox — sombra {theme.shadows.md.radius === 0 ? 'dura' : 'suave'}
        </Text>
      </ShadowBox>
      <Pressable
        onPress={() => setThemeId(otherThemeId)}
        style={{
          borderRadius: theme.radii.md,
          backgroundColor: theme.colors.accent,
          paddingVertical: theme.spacing.sm,
          paddingHorizontal: theme.spacing.lg,
        }}
      >
        <Text
          style={{
            fontFamily: theme.typography.fontFamily.ui.semibold,
            color: theme.colors.onAccent,
          }}
        >
          Trocar para {theme.id === 'minimalista' ? 'Esportivo' : 'Minimalista'}
        </Text>
      </Pressable>
    </View>
  );
}
