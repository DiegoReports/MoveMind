// T034 — sessão de um amigo (spec C11): assina a presença + o canal da sessão dele
// (`useFriendSession`, que por baixo usa `watchFriendPresence` de T030 e
// `watchSessionBroadcast` de T033) e mostra nome/modalidade/métricas ao vivo.
// T039/T040/T041 — envio de incentivo (spec C12/C13/C14): #Bora! (1 toque), Sons (Frase/
// Efeito) e Voz (gravar ≤10s) → `sendIncentive(...)`. UI confirma na hora (otimista, sem
// esperar a rede) — mesmo espírito de "entrega ≤1s p95, best-effort" do plan §2.1; só aparece
// com a sessão do amigo ATIVA (RLS já bloqueia no servidor pra qualquer outro estado — isto
// aqui é só UX, não é a camada de segurança).
import { useEffect, useState } from 'react';
import * as Linking from 'expo-linking';
import { useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, Text, View } from 'react-native';

import { ActionButton } from '@/components/action-button';
import { MODALIDADE_LABELS } from '@/components/modality-picker';
import { ShadowBox } from '@/components/shadow-box';
import { SoundPicker } from '@/components/sound-picker';
import { getFriendDisplayName } from '@/features/friends/friendship-service';
import { sendIncentive } from '@/features/incentives/incentive-service';
import {
  MAX_VOICE_RECORDING_SECONDS,
  useVoiceRecorder,
} from '@/features/incentives/voice-recorder';
import { uploadVoiceIncentive } from '@/features/incentives/voice-upload-service';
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

// T041 — controle de gravação de Voz (spec C14): grava ≤10s (`useVoiceRecorder`, auto-stop
// embutido), sobe pro Storage e envia assim que para de gravar. Permissão de microfone negada
// vira um estado PRÓPRIO (`status === 'permission-denied'`) que só desabilita este controle —
// #Bora!/Sons continuam funcionando (ver `use-voice-recorder.ts`).
function VoiceRecorderControl({
  sessionId,
  recipientId,
  onSent,
}: {
  sessionId: string;
  recipientId: string;
  onSent: (label: string) => void;
}) {
  const { theme } = useTheme();
  const { status, elapsedSeconds, uri, errorMessage, start, stop } = useVoiceRecorder();
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    if (status !== 'stopped' || !uri) return;
    let cancelado = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- dispara um upload assíncrono ao detectar uma nova gravação pronta (`uri` mudou); "enviando" precisa refletir isso já na primeira render após o efeito rodar, mesmo padrão de `carregar()` em amigos.tsx.
    setEnviando(true);
    uploadVoiceIncentive({ sessionId, localUri: uri })
      .then((path) => sendIncentive({ sessionId, recipientId, type: 'voz', url: path }))
      .then(() => {
        if (!cancelado) onSent('Você mandou uma voz agora');
      })
      .catch(() => {
        // Best-effort/otimista — mesmo espírito dos outros handlers desta tela (ver
        // `handleEnviarBora`).
      })
      .finally(() => {
        if (!cancelado) setEnviando(false);
      });
    return () => {
      cancelado = true;
    };
  }, [status, uri, sessionId, recipientId, onSent]);

  if (status === 'permission-denied') {
    return (
      <View style={{ gap: theme.spacing.sm }}>
        <Text style={[textStyle(theme, 'bodySmall'), { color: theme.colors.inkMuted }]}>
          Permissão de microfone negada — ative para gravar um incentivo de voz.
        </Text>
        <ActionButton
          label="Ativar nas Configurações"
          accessibilityLabel="Abrir as configurações do app para ativar o microfone"
          variant="outline"
          onPress={() => void Linking.openSettings()}
        />
      </View>
    );
  }

  if (status === 'recording') {
    return (
      <ActionButton
        label={`Parar e enviar (${elapsedSeconds}s/${MAX_VOICE_RECORDING_SECONDS}s)`}
        accessibilityLabel="Parar a gravação e enviar o incentivo de voz"
        variant="outline"
        onPress={() => void stop()}
      />
    );
  }

  return (
    <View style={{ gap: theme.spacing.xs }}>
      <ActionButton
        label={enviando ? 'Enviando…' : 'Gravar voz'}
        accessibilityLabel="Gravar um incentivo de voz de até 10 segundos"
        variant="outline"
        disabled={enviando}
        onPress={() => void start()}
      />
      {status === 'error' && errorMessage ? (
        <Text style={[textStyle(theme, 'bodySmall'), { color: theme.colors.danger }]}>
          {`Não foi possível gravar: ${errorMessage}`}
        </Text>
      ) : null}
    </View>
  );
}

// --- tela -----------------------------------------------------------------------------------

export default function AmigoScreen() {
  const { id: friendId } = useLocalSearchParams<{ id: string }>();
  const { theme } = useTheme();
  const { sessionId, activityType, status, metrics, channelError, isTakingTooLong } =
    useFriendSession(friendId);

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

  const [envioFeedback, setEnvioFeedback] = useState<string | null>(null);

  function handleEnviarBora() {
    if (!sessionId) return;
    setEnvioFeedback('Você mandou #Bora! agora');
    sendIncentive({ sessionId, recipientId: friendId, type: 'bora' }).catch(() => {
      // Best-effort/otimista (comentário acima) — se a rede cair no meio do caminho o amigo
      // simplesmente não recebe; não desfazemos a confirmação já mostrada, mesmo espírito do
      // broadcast de métricas (T033) tolerando perder eventos.
    });
  }

  function handleEnviarSom(soundId: string) {
    if (!sessionId) return;
    setEnvioFeedback('Você mandou um som agora');
    sendIncentive({ sessionId, recipientId: friendId, type: 'som', soundId }).catch(() => {
      // Best-effort/otimista — mesmo espírito de handleEnviarBora acima.
    });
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
            accessibilityLabel={`Estado da sessão de ${titulo}: ${channelError ? `não foi possível conectar — ${channelError}` : status ? statusLabel(status) : 'conectando'}`}
            style={{
              alignSelf: 'flex-start',
              borderRadius: theme.radii.full,
              paddingVertical: theme.spacing.xs,
              paddingHorizontal: theme.spacing.md,
              backgroundColor: theme.colors.surface,
              borderWidth: borderWidth(theme),
              borderColor: channelError ? theme.colors.danger : theme.colors.border,
            }}
          >
            <Text
              style={[
                textStyle(theme, 'caption'),
                { color: channelError ? theme.colors.danger : theme.colors.inkMuted },
              ]}
            >
              {(channelError
                ? 'Não foi possível conectar'
                : status
                  ? statusLabel(status)
                  : 'Conectando…'
              ).toUpperCase()}
            </Text>
          </View>

          {channelError ? (
            <Text
              accessibilityLiveRegion="polite"
              style={[textStyle(theme, 'bodySmall'), { color: theme.colors.danger }]}
            >
              {channelError}
            </Text>
          ) : isTakingTooLong ? (
            <Text style={[textStyle(theme, 'bodySmall'), { color: theme.colors.inkMuted }]}>
              Isso está demorando mais que o esperado.
            </Text>
          ) : null}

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

          {status === 'ativa' ? (
            <View style={{ gap: theme.spacing.sm }}>
              <Text style={[textStyle(theme, 'caption'), { color: theme.colors.inkMuted }]}>
                MANDAR INCENTIVO
              </Text>
              <ActionButton
                label="#Bora!"
                accessibilityLabel={`Mandar #Bora! para ${titulo}`}
                variant="primary"
                onPress={handleEnviarBora}
              />
              <SoundPicker onSelect={handleEnviarSom} />
              <VoiceRecorderControl
                sessionId={sessionId}
                recipientId={friendId}
                onSent={setEnvioFeedback}
              />
              {envioFeedback ? (
                <Text
                  accessibilityLiveRegion="polite"
                  style={[textStyle(theme, 'bodySmall'), { color: theme.colors.inkMuted }]}
                >
                  {envioFeedback}
                </Text>
              ) : null}
            </View>
          ) : null}
        </>
      )}
    </View>
  );
}
