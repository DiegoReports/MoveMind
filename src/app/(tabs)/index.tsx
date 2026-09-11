// T026 — Início mínima: escolher modalidade e "Iniciar treino" → `sessao/[id]`. Só o
// necessário para iniciar uma sessão; feed/presença ("treinando agora") ficam para P2.
import { useState } from 'react';
import * as Crypto from 'expo-crypto';
import { router } from 'expo-router';
import { Text, View } from 'react-native';

import { ModalityPicker } from '@/components/modality-picker';
import type { ActivityType, ModalityOption } from '@/components/modality-picker';
import { PressableOpacity } from '@/components/pressable-opacity';
import { borderWidth, textStyle, useTheme } from '@/theme';
import type { ThemeId } from '@/theme';

/** Rótulos em português; valores batendo exatamente com o check constraint de
 * `sessions.activity_type` (`supabase/migrations/20260904220523_init_schema.sql`). */
const MODALIDADES: readonly ModalityOption[] = [
  { value: 'corrida', label: 'Corrida' },
  { value: 'bike', label: 'Bike' },
  { value: 'trilha', label: 'Trilha' },
  { value: 'caminhada', label: 'Caminhada' },
  { value: 'musculacao', label: 'Musculação' },
  { value: 'natacao', label: 'Natação' },
] as const;

export default function InicioScreen() {
  const { theme, themeId, setThemeId } = useTheme();
  const otherThemeId: ThemeId = themeId === 'minimalista' ? 'esportivo' : 'minimalista';
  const [modalidade, setModalidade] = useState<ActivityType>(MODALIDADES[0].value);

  function iniciarTreino() {
    const id = Crypto.randomUUID();
    router.push({ pathname: '/sessao/[id]', params: { id, atividade: modalidade } });
  }

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: theme.colors.background,
        paddingHorizontal: theme.spacing.xl,
        paddingTop: theme.spacing['3xl'],
        paddingBottom: theme.spacing['2xl'],
        gap: theme.spacing.xl,
      }}
    >
      <View style={{ gap: theme.spacing.xxs }}>
        <Text style={[textStyle(theme, 'display'), { color: theme.colors.ink }]}>Início</Text>
        <Text style={[textStyle(theme, 'body'), { color: theme.colors.inkMuted }]}>
          Escolha a modalidade e comece.
        </Text>
      </View>

      <View style={{ gap: theme.spacing.md }}>
        <Text style={[textStyle(theme, 'caption'), { color: theme.colors.inkMuted }]}>
          MODALIDADE
        </Text>
        <ModalityPicker options={MODALIDADES} value={modalidade} onChange={setModalidade} />
      </View>

      <View style={{ flex: 1 }} />

      <PressableOpacity
        onPress={iniciarTreino}
        accessibilityRole="button"
        accessibilityLabel="Iniciar treino"
        style={{
          width: '100%',
          minHeight: theme.spacing['5xl'],
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: theme.radii.md,
          paddingHorizontal: theme.spacing.lg,
          backgroundColor: theme.colors.accent,
        }}
      >
        <Text style={[textStyle(theme, 'button'), { color: theme.colors.onAccent }]}>
          Iniciar treino
        </Text>
      </PressableOpacity>

      <PressableOpacity
        onPress={() => setThemeId(otherThemeId)}
        accessibilityRole="button"
        accessibilityLabel={`Trocar para tema ${otherThemeId === 'minimalista' ? 'Minimalista' : 'Esportivo'}`}
        style={{
          alignSelf: 'center',
          borderRadius: theme.radii.md,
          borderWidth: borderWidth(theme),
          borderColor: theme.colors.border,
          paddingVertical: theme.spacing.sm,
          paddingHorizontal: theme.spacing.lg,
        }}
      >
        <Text style={[textStyle(theme, 'bodySmall'), { color: theme.colors.inkMuted }]}>
          Trocar para {theme.id === 'minimalista' ? 'Esportivo' : 'Minimalista'}
        </Text>
      </PressableOpacity>
    </View>
  );
}
