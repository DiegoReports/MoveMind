// T034 — sessão de um amigo (spec C11): assina a presença + o canal da sessão dele
// (`useFriendSession`, que por baixo usa `watchFriendPresence` de T030 e
// `watchSessionBroadcast` de T033) e mostra nome/modalidade/métricas ao vivo. Enviar incentivo
// (#Bora!/Sons/Voz) é T039–T041 — esta tela só mostra o que está acontecendo com o amigo.
import { useEffect, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, Text, View } from 'react-native';

import { MODALIDADE_LABELS } from '@/components/modality-picker';
import { ShadowBox } from '@/components/shadow-box';
import { getFriendDisplayName } from '@/features/friends/friendship-service';
import type { SessionStatus } from '@/features/session/state-machine';
import { useFriendSession } from '@/features/session/use-friend-session';
import { borderWidth, textStyle, useTheme } from '@/theme';
import type { Theme } from '@/theme';

// --- formatação (pequenas, ficam inline — mesmo critério de `sessao/[id].tsx`) -------------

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

function statusLabel(status: SessionStatus): string {
  switch (status) {
    case 'iniciando':
      return 'Preparando…';
    case 'ativa':
      return 'Ao vivo';
    case 'pausada':
      return 'Pausada';
    case 'travada':
      return 'Tela travada';
    case 'encerrando':
      return 'Encerrando…';
    case 'encerrada':
      return 'Encerrada';
    default:
      return status;
  }
}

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

// --- tela -----------------------------------------------------------------------------------

export default function AmigoScreen() {
  const { id: friendId } = useLocalSearchParams<{ id: string }>();
  const { theme } = useTheme();
  const { sessionId, activityType, status, metrics } = useFriendSession(friendId);

  const [displayName, setDisplayName] = useState<string | null>(null);
  useEffect(() => {
    let cancelado = false;
    getFriendDisplayName(friendId)
      .then((nome) => {
        if (!cancelado) setDisplayName(nome);
      })
      .catch(() => {
        // Best-effort: sem nome, a tela cai pro próprio id (ver `titulo` abaixo) — não é um
        // erro que trava a visualização das métricas ao vivo.
      });
    return () => {
      cancelado = true;
    };
  }, [friendId]);

  const titulo = displayName ?? friendId;
  const modalidadeLabel = activityType
    ? (MODALIDADE_LABELS.get(activityType) ?? activityType)
    : null;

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
        <Text style={[textStyle(theme, 'display'), { color: theme.colors.ink }]}>{titulo}</Text>
        {modalidadeLabel ? (
          <Text style={[textStyle(theme, 'body'), { color: theme.colors.inkMuted }]}>
            {modalidadeLabel}
          </Text>
        ) : null}
      </View>

      {!sessionId ? (
        <View
          style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: theme.spacing.sm }}
        >
          <ActivityIndicator color={theme.colors.ink} />
          <Text
            style={[
              textStyle(theme, 'body'),
              { color: theme.colors.inkMuted, textAlign: 'center' },
            ]}
          >
            Esperando {titulo} começar a treinar…
          </Text>
        </View>
      ) : (
        <>
          <View
            accessible
            accessibilityRole="text"
            accessibilityLabel={`Estado da sessão de ${titulo}: ${status ? statusLabel(status) : 'conectando'}`}
            style={{
              alignSelf: 'flex-start',
              borderRadius: theme.radii.full,
              paddingVertical: theme.spacing.xs,
              paddingHorizontal: theme.spacing.md,
              backgroundColor: theme.colors.surface,
              borderWidth: borderWidth(theme),
              borderColor: theme.colors.border,
            }}
          >
            <Text style={[textStyle(theme, 'caption'), { color: theme.colors.inkMuted }]}>
              {(status ? statusLabel(status) : 'Conectando…').toUpperCase()}
            </Text>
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
                {formatDuration(metrics?.durationSeconds ?? 0)}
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
                value={formatDistance(metrics?.distanceMeters ?? 0)}
              />
              <MetricStat
                theme={theme}
                label="Ritmo"
                value={formatPace(metrics?.paceSecondsPerKm ?? null)}
              />
            </View>
          </ShadowBox>
        </>
      )}
    </View>
  );
}
