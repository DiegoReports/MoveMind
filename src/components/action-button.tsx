// T039 — extraído de `sessao/[id].tsx` (T020), onde vivia como função local não-exportada.
// `amigo/[id].tsx` precisa do mesmo estilo de botão para #Bora!/Sons/Voz — duplicar o
// componente duplicaria os tokens visuais (regra do design system, zero cor/fonte hard-coded
// por tela). Diferente do original: usa `useTheme()` internamente em vez de receber `theme`
// como prop (mesmo padrão de `ModalityPicker`), então os call-sites não precisam mais passar
// `theme={theme}`.
import { Text } from 'react-native';

import { PressableOpacity } from '@/components/pressable-opacity';
import { borderWidth, textStyle, useTheme } from '@/theme';

export type ActionButtonVariant = 'primary' | 'outline';

export function ActionButton({
  label,
  accessibilityLabel,
  variant,
  onPress,
  disabled = false,
}: {
  label: string;
  accessibilityLabel: string;
  variant: ActionButtonVariant;
  onPress: () => void;
  /** T041 — usado pelo controle de gravação de Voz enquanto o upload está em andamento, pra
   * evitar disparar uma segunda gravação por cima da que já está subindo. */
  disabled?: boolean;
}) {
  const { theme } = useTheme();
  const isPrimary = variant === 'primary';
  return (
    <PressableOpacity
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      style={{
        width: '100%',
        // alvo de toque acessível (~48px) — reaproveita o token de espaçamento em vez de um
        // número solto.
        minHeight: theme.spacing['5xl'],
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: theme.radii.md,
        paddingHorizontal: theme.spacing.lg,
        backgroundColor: isPrimary ? theme.colors.accent : theme.colors.surface,
        borderWidth: isPrimary ? 0 : borderWidth(theme),
        // Borda de componente interativo precisa de contraste 3:1 — `border` do tema é
        // deliberadamente discreto demais para isso (ver comentário em `theme/colors.ts`),
        // por isso `ink` aqui, não `border`.
        borderColor: theme.colors.ink,
        opacity: disabled ? 0.6 : 1,
      }}
    >
      <Text
        style={[
          textStyle(theme, 'button'),
          { color: isPrimary ? theme.colors.onAccent : theme.colors.ink },
        ]}
      >
        {label}
      </Text>
    </PressableOpacity>
  );
}
