// T020 — tela de sessão ao vivo: métricas + controles Pausar/Retomar e Travar.
// Toda a lógica (máquina de estados + métricas de GPS) já vem pronta de `useLiveSession()`;
// esta tela só lê `state`/`metrics` e chama as ações. Nenhum valor visual é hard-coded aqui —
// tudo vem de `theme.*` (constitution §6), então o mesmo JSX funciona nos dois temas.
import type { ReactNode } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, Text, View, type TextStyle } from 'react-native';

import { ShadowBox } from '@/components/shadow-box';
import type { SessionStatus } from '@/features/session/state-machine';
import { useLiveSession } from '@/features/session/use-live-session';
import { useTheme } from '@/theme';
import type { Theme, TypeScaleStyleKey } from '@/theme';

// --- formatação (pequenas, ficam inline conforme combinado) -----------------------------

function formatDistance(distanceMeters: number): string {
  return `${(distanceMeters / 1000).toFixed(2)} km`;
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function formatDuration(durationSeconds: number): string {
  const total = Math.floor(durationSeconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  return hours > 0
    ? `${hours}:${pad2(minutes)}:${pad2(seconds)}`
    : `${pad2(minutes)}:${pad2(seconds)}`;
}

function formatPace(paceSecondsPerKm: number | null): string {
  if (paceSecondsPerKm === null) return '—';
  const total = Math.round(paceSecondsPerKm);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${pad2(seconds)} /km`;
}

// --- helpers theme-aware (nenhuma cor/fonte solta abaixo deste ponto) -------------------

/** Espessura de borda por tema: hairline suave (Minimalista) vs traço grosso (Esportivo,
 * neobrutalismo) — mesma técnica já usada em `(tabs)/index.tsx`, aplicada aqui a todo bloco
 * com borda desta tela para ficar consistente. */
function borderWidth(theme: Theme): number {
  return theme.shadows.md.radius === 0 ? 2 : StyleSheet.hairlineWidth;
}

/** Resolve família/tamanho/altura de linha de um estilo da escala tipográfica do tema ativo —
 * nunca uma fonte/tamanho soltos por tela. Cor fica a cargo de quem chama (varia por contexto). */
function textStyle(theme: Theme, key: TypeScaleStyleKey): TextStyle {
  const entry = theme.typography.scale[key];
  return {
    fontFamily: theme.typography.fontFamily[entry.role][entry.weight],
    fontSize: entry.fontSize,
    lineHeight: entry.lineHeight,
    letterSpacing: entry.letterSpacing,
  };
}

function assertUnreachable(value: never): never {
  throw new Error(`Estado de sessão não tratado: ${String(value)}`);
}

function statusLabel(status: SessionStatus): string {
  switch (status) {
    case 'iniciando':
      return 'Preparando…';
    case 'ativa':
      return 'Ao vivo';
    case 'pausada':
      return 'Pausada';
    case 'travada':
      return 'Travada';
    case 'encerrando':
      return 'Encerrando…';
    case 'encerrada':
      return 'Encerrada';
    default:
      return assertUnreachable(status);
  }
}

type StatusPalette = { background: string; foreground: string; bordered: boolean };

/** Cor do indicador de estado: `live` só para "ativa" (é literalmente o token de "ao vivo" do
 * tema), `primary` para "travada" (chama mais atenção que os estados neutros), superfície com
 * borda para os demais (neutro, não compete com os indicadores acima). */
function statusPalette(theme: Theme, status: SessionStatus): StatusPalette {
  switch (status) {
    case 'ativa':
      return { background: theme.colors.live, foreground: theme.colors.onLive, bordered: false };
    case 'travada':
      return {
        background: theme.colors.primary,
        foreground: theme.colors.onPrimary,
        bordered: false,
      };
    case 'pausada':
    case 'iniciando':
    case 'encerrando':
    case 'encerrada':
      return {
        background: theme.colors.surface,
        foreground: theme.colors.inkMuted,
        bordered: true,
      };
    default:
      return assertUnreachable(status);
  }
}

// --- subcomponentes (ficam neste arquivo — sem novo módulo/dependência) -----------------

function MetricStat({ theme, label, value }: { theme: Theme; label: string; value: string }) {
  return (
    <View style={{ alignItems: 'center', gap: theme.spacing.xxs }}>
      <Text style={[textStyle(theme, 'caption'), { color: theme.colors.inkMuted }]}>
        {label.toUpperCase()}
      </Text>
      <Text style={[textStyle(theme, 'h2'), { color: theme.colors.ink }]}>{value}</Text>
    </View>
  );
}

type ActionButtonVariant = 'primary' | 'outline';

function ActionButton({
  theme,
  label,
  accessibilityLabel,
  variant,
  onPress,
}: {
  theme: Theme;
  label: string;
  accessibilityLabel: string;
  variant: ActionButtonVariant;
  onPress: () => void;
}) {
  const isPrimary = variant === 'primary';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => ({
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
        opacity: pressed ? 0.85 : 1,
      })}
    >
      <Text
        style={[
          textStyle(theme, 'button'),
          { color: isPrimary ? theme.colors.onAccent : theme.colors.ink },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

// --- tela ---------------------------------------------------------------------------------

export default function SessaoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { theme } = useTheme();
  const { state, metrics, metricsError, pausar, retomar, travar, destravar } = useLiveSession();

  const palette = statusPalette(theme, state.status);

  let controls: ReactNode;
  switch (state.status) {
    case 'iniciando':
      controls = (
        <Text
          style={[textStyle(theme, 'body'), { color: theme.colors.inkMuted, textAlign: 'center' }]}
        >
          Preparando sessão…
        </Text>
      );
      break;

    case 'ativa':
      controls = (
        <View style={{ flexDirection: 'row', gap: theme.spacing.md }}>
          <View style={{ flex: 1 }}>
            <ActionButton
              theme={theme}
              label="Pausar"
              accessibilityLabel="Pausar sessão"
              variant="outline"
              onPress={pausar}
            />
          </View>
          <View style={{ flex: 1 }}>
            <ActionButton
              theme={theme}
              label="Travar"
              accessibilityLabel="Travar controles da tela"
              variant="outline"
              onPress={travar}
            />
          </View>
        </View>
      );
      break;

    case 'pausada':
      controls = (
        <ActionButton
          theme={theme}
          label="Retomar"
          accessibilityLabel="Retomar sessão"
          variant="primary"
          onPress={retomar}
        />
      );
      break;

    case 'travada':
      // Isto é só a transição de estado via toque simples. A trava "de verdade" — bloquear
      // todos os toques da tela, auto-trava aos 30s e destravar segurando com háptico — é a
      // T022, uma tarefa futura separada que consome este mesmo `state.status === 'travada'`.
      controls = (
        <View style={{ gap: theme.spacing.md }}>
          <View
            style={{
              alignItems: 'center',
              paddingVertical: theme.spacing.md,
              borderRadius: theme.radii.md,
              backgroundColor: theme.colors.surface,
              borderWidth: borderWidth(theme),
              borderColor: theme.colors.border,
            }}
          >
            <Text style={[textStyle(theme, 'bodySmall'), { color: theme.colors.ink }]}>
              Tela travada — toque em Destravar para continuar
            </Text>
          </View>
          <ActionButton
            theme={theme}
            label="Destravar"
            accessibilityLabel="Destravar tela"
            variant="primary"
            onPress={destravar}
          />
        </View>
      );
      break;

    case 'encerrando':
    case 'encerrada':
      // Não alcançável a partir desta tela (não há controle de encerrar aqui — T021) — só
      // defensivo, caso o estado chegue por outro caminho no futuro.
      controls = (
        <Text
          style={[textStyle(theme, 'body'), { color: theme.colors.inkMuted, textAlign: 'center' }]}
        >
          {statusLabel(state.status)}
        </Text>
      );
      break;

    default:
      controls = assertUnreachable(state.status);
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <View
        style={{
          flex: 1,
          justifyContent: 'space-between',
          paddingHorizontal: theme.spacing.xl,
          paddingTop: theme.spacing['3xl'],
          paddingBottom: theme.spacing['2xl'],
          gap: theme.spacing.xl,
        }}
      >
        <View style={{ gap: theme.spacing.sm }}>
          <Text style={[textStyle(theme, 'caption'), { color: theme.colors.inkMuted }]}>
            Sessão {id}
          </Text>
          <View
            accessible
            accessibilityRole="text"
            accessibilityLabel={`Estado da sessão: ${statusLabel(state.status)}`}
            style={{
              alignSelf: 'flex-start',
              borderRadius: theme.radii.full,
              paddingVertical: theme.spacing.xs,
              paddingHorizontal: theme.spacing.md,
              backgroundColor: palette.background,
              borderWidth: palette.bordered ? borderWidth(theme) : 0,
              borderColor: theme.colors.border,
            }}
          >
            <Text style={[textStyle(theme, 'caption'), { color: palette.foreground }]}>
              {statusLabel(state.status).toUpperCase()}
            </Text>
          </View>
          {metricsError ? (
            <Text
              accessibilityLiveRegion="polite"
              style={[textStyle(theme, 'bodySmall'), { color: theme.colors.danger }]}
            >
              {`Aviso: ${metricsError}`}
            </Text>
          ) : null}
        </View>

        <ShadowBox
          shadowKey="lg"
          style={{
            backgroundColor: theme.colors.surface,
            borderWidth: borderWidth(theme),
            borderColor: theme.colors.border,
            paddingVertical: theme.spacing['2xl'],
            paddingHorizontal: theme.spacing.xl,
          }}
        >
          <View style={{ alignItems: 'center', gap: theme.spacing.xxs }}>
            <Text style={[textStyle(theme, 'caption'), { color: theme.colors.inkMuted }]}>
              DURAÇÃO
            </Text>
            <Text style={[textStyle(theme, 'display'), { color: theme.colors.ink }]}>
              {formatDuration(metrics.durationSeconds)}
            </Text>
          </View>
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-around',
              marginTop: theme.spacing.xl,
              paddingTop: theme.spacing.lg,
              borderTopWidth: borderWidth(theme),
              borderTopColor: theme.colors.border,
            }}
          >
            <MetricStat
              theme={theme}
              label="Distância"
              value={formatDistance(metrics.distanceMeters)}
            />
            <MetricStat theme={theme} label="Ritmo" value={formatPace(metrics.paceSecondsPerKm)} />
          </View>
        </ShadowBox>

        <View style={{ gap: theme.spacing.md }}>{controls}</View>
      </View>
    </View>
  );
}
