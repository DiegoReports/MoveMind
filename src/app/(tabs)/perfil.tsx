import { router } from 'expo-router';
import { Text, View } from 'react-native';

import { PressableOpacity } from '@/components/pressable-opacity';
import { useAuthSession } from '@/features/auth/use-auth-session';
import { borderWidth, textStyle, useTheme } from '@/theme';

export default function PerfilScreen() {
  const { theme } = useTheme();
  const { session } = useAuthSession();
  const userId = session?.user.id;

  return (
    <View
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        gap: theme.spacing.md,
        backgroundColor: theme.colors.background,
        paddingHorizontal: theme.spacing.xl,
      }}
    >
      <Text style={[textStyle(theme, 'display'), { color: theme.colors.ink }]}>Perfil</Text>

      {userId ? (
        <View
          style={{
            width: '100%',
            gap: theme.spacing.xxs,
            borderRadius: theme.radii.md,
            borderWidth: borderWidth(theme),
            borderColor: theme.colors.border,
            backgroundColor: theme.colors.surface,
            paddingVertical: theme.spacing.md,
            paddingHorizontal: theme.spacing.lg,
          }}
        >
          <Text style={[textStyle(theme, 'caption'), { color: theme.colors.inkMuted }]}>
            SEU ID
          </Text>
          <Text selectable style={[textStyle(theme, 'bodySmall'), { color: theme.colors.ink }]}>
            {userId}
          </Text>
          <Text style={[textStyle(theme, 'caption'), { color: theme.colors.inkMuted }]}>
            Toque e segure para copiar. Compartilhe com quem você quer adicionar como amigo — a
            outra pessoa cola esse ID na aba Amigos.
          </Text>
        </View>
      ) : null}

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
