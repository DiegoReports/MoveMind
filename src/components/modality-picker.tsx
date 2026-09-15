// T026 — seletor de modalidade da tela de Início. Grade de chips tocáveis; puramente
// controlado (`value`/`onChange`), sem estado próprio — quem decide o default (ou a ausência
// dele) é a tela que o usa.
import { Text, View } from 'react-native';

import { PressableOpacity } from '@/components/pressable-opacity';
import { borderWidth, textStyle, useTheme } from '@/theme';
import type { Theme } from '@/theme';

/** Valores EXATOS do check constraint `sessions.activity_type`
 * (`supabase/migrations/20260904220523_init_schema.sql`) — não inventar variações. */
export type ActivityType = 'corrida' | 'bike' | 'trilha' | 'caminhada' | 'musculacao' | 'natacao';

export type ModalityOption = {
  value: ActivityType;
  /** Rótulo em português exibido na UI (o valor interno continua sendo `value`). */
  label: string;
};

export type ModalityPickerProps = {
  options: readonly ModalityOption[];
  value: ActivityType | null;
  onChange: (value: ActivityType) => void;
};

/** Rótulos em português; valores batendo exatamente com o check constraint de
 * `sessions.activity_type` (`supabase/migrations/20260904220523_init_schema.sql`). Fonte
 * única — Início (T026) e a tela de um amigo (T034, rótulo da modalidade que ele está
 * treinando) usam a mesma lista, pra nunca divergir o texto mostrado. */
export const MODALIDADES: readonly ModalityOption[] = [
  { value: 'corrida', label: 'Corrida' },
  { value: 'bike', label: 'Bike' },
  { value: 'trilha', label: 'Trilha' },
  { value: 'caminhada', label: 'Caminhada' },
  { value: 'musculacao', label: 'Musculação' },
  { value: 'natacao', label: 'Natação' },
] as const;

/** Rótulo em português por `activityType` — quem consome (ex.: `PresencePayload`) só carrega o
 * valor cru do banco; sem entrada correspondente (modalidade nova, ainda sem rótulo aqui) cai
 * pro próprio valor em vez de esconder a informação. */
export const MODALIDADE_LABELS = new Map<string, string>(
  MODALIDADES.map((modalidade) => [modalidade.value, modalidade.label]),
);

function ModalityChip({
  theme,
  option,
  selected,
  onPress,
}: {
  theme: Theme;
  option: ModalityOption;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <PressableOpacity
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Modalidade ${option.label}`}
      accessibilityState={{ selected }}
      style={{
        // Alvo de toque acessível (~48px) — mesmo token usado como altura mínima de botão em
        // `sessao/[id].tsx` (`ActionButton`, `theme.spacing['5xl']`).
        minHeight: theme.spacing['5xl'],
        minWidth: theme.spacing['6xl'],
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: theme.radii.md,
        paddingHorizontal: theme.spacing.lg,
        paddingVertical: theme.spacing.sm,
        backgroundColor: selected ? theme.colors.accent : theme.colors.surface,
        borderWidth: borderWidth(theme),
        // Selecionado usa `ink` (contraste de borda de componente interativo, mesma regra do
        // `ActionButton`); não selecionado usa `border` — discreto, não compete com o escolhido.
        borderColor: selected ? theme.colors.ink : theme.colors.border,
      }}
    >
      <Text
        style={[
          textStyle(theme, 'button'),
          { color: selected ? theme.colors.onAccent : theme.colors.ink },
        ]}
      >
        {option.label}
      </Text>
    </PressableOpacity>
  );
}

/** Grade de modalidades — `flexWrap` em vez de grade fixa por coluna: número de opções (hoje 6)
 * pode crescer sem precisar recalcular layout. */
export function ModalityPicker({ options, value, onChange }: ModalityPickerProps) {
  const { theme } = useTheme();

  return (
    <View
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: theme.spacing.sm,
      }}
    >
      {options.map((option) => (
        <ModalityChip
          key={option.value}
          theme={theme}
          option={option}
          selected={option.value === value}
          onPress={() => onChange(option.value)}
        />
      ))}
    </View>
  );
}
