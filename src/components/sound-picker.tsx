// T040 — seleção de Frase/Efeito (spec C13). Mesmo padrão de `modality-picker.tsx`: grid de
// chips tocáveis, controlado, sem estado próprio — mas com 2 grupos rotulados ("Frases"/
// "Efeitos") em vez de uma lista única. Toque único já dispara `onSelect` — sem passo de
// confirmação extra, mesma filosofia de 1 toque do #Bora!.
import { Text, View } from 'react-native';

import { PressableOpacity } from '@/components/pressable-opacity';
import {
  SOUND_CATALOG,
  type SoundCatalogEntry,
  type SoundGroup,
} from '@/features/incentives/sound-catalog';
import { borderWidth, textStyle, useTheme } from '@/theme';
import type { Theme } from '@/theme';

const GROUP_LABELS: Record<SoundGroup, string> = {
  frase: 'Frases',
  efeito: 'Efeitos',
};

function SoundChip({
  theme,
  entry,
  onSelect,
}: {
  theme: Theme;
  entry: SoundCatalogEntry;
  onSelect: (soundId: string) => void;
}) {
  return (
    <PressableOpacity
      onPress={() => onSelect(entry.id)}
      accessibilityRole="button"
      accessibilityLabel={`Mandar som ${entry.label}`}
      style={{
        minHeight: theme.spacing['5xl'],
        minWidth: theme.spacing['6xl'],
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: theme.radii.md,
        paddingHorizontal: theme.spacing.lg,
        paddingVertical: theme.spacing.sm,
        backgroundColor: theme.colors.surface,
        borderWidth: borderWidth(theme),
        borderColor: theme.colors.border,
      }}
    >
      <Text style={[textStyle(theme, 'button'), { color: theme.colors.ink }]}>{entry.label}</Text>
    </PressableOpacity>
  );
}

export function SoundPicker({ onSelect }: { onSelect: (soundId: string) => void }) {
  const { theme } = useTheme();
  const grupos: SoundGroup[] = ['frase', 'efeito'];

  return (
    <View style={{ gap: theme.spacing.md }}>
      {grupos.map((grupo) => {
        const entries = SOUND_CATALOG.filter((entry) => entry.group === grupo);
        if (entries.length === 0) return null;
        return (
          <View key={grupo} style={{ gap: theme.spacing.sm }}>
            <Text style={[textStyle(theme, 'caption'), { color: theme.colors.inkMuted }]}>
              {GROUP_LABELS[grupo].toUpperCase()}
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm }}>
              {entries.map((entry) => (
                <SoundChip key={entry.id} theme={theme} entry={entry} onSelect={onSelect} />
              ))}
            </View>
          </View>
        );
      })}
    </View>
  );
}
