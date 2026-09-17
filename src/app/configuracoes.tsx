// T024 — Configurações mínimas dos limiares de segurança da sessão: auto-trava, lembrete de
// pausa longa e tempo de hold (encerrar/destravar). Cada linha é um preset de valores, não um
// campo numérico livre — evita configurar um limiar sem sentido (ex.: 0s) por engano.
import { router } from 'expo-router';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PressableOpacity } from '@/components/pressable-opacity';
import { useSignOut } from '@/features/auth/use-sign-out';
import { DEFAULT_SESSION_SETTINGS } from '@/features/session/session-settings-storage';
import { useSessionSettings } from '@/features/session/session-settings-provider';
import { borderWidth, textStyle, useTheme } from '@/theme';
import type { Theme } from '@/theme';

type PresetOption<TValue extends number> = {
  readonly value: TValue;
  readonly label: string;
};

function PresetRow<TValue extends number>({
  theme,
  title,
  options,
  value,
  onChange,
}: {
  theme: Theme;
  title: string;
  options: readonly PresetOption<TValue>[];
  value: TValue;
  onChange: (value: TValue) => void;
}) {
  return (
    <View style={{ gap: theme.spacing.sm }}>
      <Text style={[textStyle(theme, 'caption'), { color: theme.colors.inkMuted }]}>
        {title.toUpperCase()}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm }}>
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <PressableOpacity
              key={option.value}
              onPress={() => onChange(option.value)}
              accessibilityRole="button"
              accessibilityLabel={`${title}: ${option.label}`}
              accessibilityState={{ selected }}
              style={{
                minHeight: theme.spacing['5xl'],
                minWidth: theme.spacing['6xl'],
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: theme.radii.md,
                paddingHorizontal: theme.spacing.lg,
                paddingVertical: theme.spacing.sm,
                backgroundColor: selected ? theme.colors.accent : theme.colors.surface,
                borderWidth: borderWidth(theme),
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
        })}
      </View>
    </View>
  );
}

const OPCOES_AUTO_TRAVA: readonly PresetOption<number>[] = [
  { value: 15_000, label: '15s' },
  { value: 30_000, label: '30s' },
  { value: 45_000, label: '45s' },
];

const OPCOES_PAUSA_LONGA: readonly PresetOption<number>[] = [
  { value: 300_000, label: '5min' },
  { value: 600_000, label: '10min' },
  { value: 900_000, label: '15min' },
];

const OPCOES_HOLD: readonly PresetOption<number>[] = [
  { value: 1_000, label: '1s' },
  { value: 2_000, label: '2s' },
  { value: 3_000, label: '3s' },
];

export default function ConfiguracoesScreen() {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const { settings, setSettings } = useSessionSettings();
  const { signingOut, error: signOutError, confirmSignOut } = useSignOut();

  return (
    <ScrollView
      contentContainerStyle={{
        flexGrow: 1,
        backgroundColor: theme.colors.background,
        paddingHorizontal: theme.spacing.xl,
        paddingTop: theme.spacing['3xl'],
        // Soma o inset da barra de navegação/gestos do Android (edge-to-edge forçado desde o
        // SDK 57) ao padding mínimo do design system — sem isso "Voltar" fica encoberto.
        paddingBottom: theme.spacing['2xl'] + insets.bottom,
        gap: theme.spacing.xl,
      }}
      style={{ backgroundColor: theme.colors.background }}
    >
      <View style={{ gap: theme.spacing.xxs }}>
        <Text style={[textStyle(theme, 'display'), { color: theme.colors.ink }]}>
          Configurações
        </Text>
        <Text style={[textStyle(theme, 'body'), { color: theme.colors.inkMuted }]}>
          Limiares de segurança da sessão ao vivo.
        </Text>
      </View>

      <PresetRow
        theme={theme}
        title="Auto-trava (inatividade)"
        options={OPCOES_AUTO_TRAVA}
        value={settings.autoTravaTimeoutMs}
        onChange={(autoTravaTimeoutMs) => setSettings({ ...settings, autoTravaTimeoutMs })}
      />

      <PresetRow
        theme={theme}
        title="Lembrete de pausa longa"
        options={OPCOES_PAUSA_LONGA}
        value={settings.pausaLongaLembreteMs}
        onChange={(pausaLongaLembreteMs) => setSettings({ ...settings, pausaLongaLembreteMs })}
      />

      <PresetRow
        theme={theme}
        title="Tempo de hold (encerrar/destravar)"
        options={OPCOES_HOLD}
        value={settings.holdDurationMs}
        onChange={(holdDurationMs) => setSettings({ ...settings, holdDurationMs })}
      />

      <View style={{ flex: 1 }} />

      <PressableOpacity
        onPress={() => setSettings(DEFAULT_SESSION_SETTINGS)}
        accessibilityRole="button"
        accessibilityLabel="Restaurar os valores padrão"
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
          Restaurar padrão
        </Text>
      </PressableOpacity>

      <PressableOpacity
        onPress={() => router.back()}
        accessibilityRole="button"
        accessibilityLabel="Voltar"
        style={{
          width: '100%',
          minHeight: theme.spacing['5xl'],
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: theme.radii.md,
          backgroundColor: theme.colors.accent,
        }}
      >
        <Text style={[textStyle(theme, 'button'), { color: theme.colors.onAccent }]}>Voltar</Text>
      </PressableOpacity>

      <PressableOpacity
        onPress={confirmSignOut}
        disabled={signingOut}
        accessibilityRole="button"
        accessibilityLabel="Sair da conta"
        accessibilityState={{ disabled: signingOut }}
        style={{
          width: '100%',
          minHeight: theme.spacing['5xl'],
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: theme.radii.md,
          backgroundColor: theme.colors.danger,
          opacity: signingOut ? 0.6 : 1,
        }}
      >
        <Text style={[textStyle(theme, 'button'), { color: theme.colors.onDanger }]}>
          {signingOut ? 'Saindo…' : 'Sair da conta'}
        </Text>
      </PressableOpacity>

      {signOutError ? (
        <Text
          accessibilityLiveRegion="polite"
          style={[textStyle(theme, 'bodySmall'), { color: theme.colors.danger }]}
        >
          {signOutError}
        </Text>
      ) : null}
    </ScrollView>
  );
}
