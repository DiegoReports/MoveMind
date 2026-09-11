import { router } from 'expo-router';
import { Text, View } from 'react-native';

import { PressableOpacity } from '@/components/pressable-opacity';
import { borderWidth, textStyle, useTheme } from '@/theme';

export default function PerfilScreen() {
  const { theme } = useTheme();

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
      <Text style={[textStyle(theme, 'display'), { color: theme.colors.ink }]}>Perfil</Text>

      <PressableOpacity
        onPress={() => router.push('/configuracoes')}
        accessibilityRole="button"
        accessibilityLabel="Abrir configurações"
        style={{
          borderRadius: theme.radii.md,
          borderWidth: borderWidth(theme),
          borderColor: theme.colors.border,
          paddingVertical: theme.spacing.sm,
          paddingHorizontal: theme.spacing.lg,
        }}
      >
        <Text style={[textStyle(theme, 'button'), { color: theme.colors.ink }]}>Configurações</Text>
      </PressableOpacity>
    </View>
  );
}
