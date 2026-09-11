// T020 — tela de sessão ao vivo: métricas + controles da sessão.
// T021 — anel de "segurar para encerrar" (`HoldToConfirmRing`), disponível em `ativa`/
// `pausada`/`encerrando` (ver `showEndRing` abaixo). Reservado só pra encerrar — destravar usa
// `HoldToFillButton` (barra retangular, não anel; ver `case 'travada'`).
// T022 — trava de tela: `registrarInteracao()` reinicia a auto-trava de 30s a cada toque
// (ver `use-live-session.ts`).
// Pausar/Retomar viram um único `PlayPauseButton` (toggle de 1 toque, C2 da spec), renderizado
// fora do `switch` (ver `showPlayPause` abaixo) — controle principal da tela.
// T023 — lembrete de pausa longa: banner no `case 'pausada'` quando `lembretePausaLongaAtivo`.
// T024 — limiares vêm de `useSessionSettings()` (Configurações), não mais das constantes
// default direto: auto-trava/pausa longa vão pro `useLiveSession(...)`, hold vai pro anel e pro
// `HoldToFillButton` via `durationMs`.
// T025 — ao alcançar "encerrada", navega pra `resumo/[id]` (stub); a gravação em `sessions`
// acontece dentro do hook (`useLiveSession`), aqui só se repassa `id`/`atividade` da rota.
// Toda a lógica (máquina de estados + métricas de GPS) já vem pronta de `useLiveSession()`;
// esta tela só lê `state`/`metrics` e chama as ações. Nenhum valor visual é hard-coded aqui —
// tudo vem de `theme.*` (constitution §6), então o mesmo JSX funciona nos dois temas.
import { useEffect, type ReactNode } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HoldToConfirmRing } from '@/components/hold-to-confirm-ring';
import { HoldToFillButton } from '@/components/hold-to-fill-button';
import { PlayPauseButton } from '@/components/play-pause-button';
import { PressableOpacity } from '@/components/pressable-opacity';
import { ShadowBox } from '@/components/shadow-box';
import { useSessionSettings } from '@/features/session/session-settings-provider';
import type { SessionStatus } from '@/features/session/state-machine';
import { useLiveSession } from '@/features/session/use-live-session';
import { borderWidth, textStyle, useTheme } from '@/theme';
import type { Theme } from '@/theme';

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
// `borderWidth`/`textStyle` agora vivem em `@/theme` (T021: o anel de "segurar para
// encerrar" também precisa deles — única implementação, ver `theme/border-width.ts`/
// `theme/text-style.ts`).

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
    <PressableOpacity
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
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

// --- tela ---------------------------------------------------------------------------------

export default function SessaoScreen() {
  const { id, atividade } = useLocalSearchParams<{ id: string; atividade?: string }>();
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const { settings } = useSessionSettings();
  const {
    state,
    metrics,
    metricsError,
    persistError,
    pausar,
    retomar,
    travar,
    destravar,
    iniciarEncerramento,
    cancelarEncerramento,
    completarEncerramento,
    registrarInteracao,
    dispensarLembretePausaLonga,
  } = useLiveSession({
    autoTravaTimeoutMs: settings.autoTravaTimeoutMs,
    pausaLongaLembreteMs: settings.pausaLongaLembreteMs,
    id,
    activityType: atividade,
  });

  // Navega pro Resumo assim que a sessão termina — a gravação em `sessions` (se `atividade`
  // veio da rota) já foi disparada dentro do hook no mesmo instante; não esperamos ela
  // terminar pra navegar (constitution: sessão degrada com elegância, treino nunca se perde).
  useEffect(() => {
    if (state.status === 'encerrada') {
      router.replace(`/resumo/${id}`);
    }
  }, [state.status, id]);

  const palette = statusPalette(theme, state.status);
  // O anel de "segurar para encerrar" (T021) fica montado nos únicos estados em que o reducer
  // aceita `ENCERRAR_HOLD_INICIADO`/`..._CANCELADO`/`..._COMPLETO` — `ativa`, `pausada` e
  // `encerrando` (o estado transitório do próprio hold). Ele é renderizado fora do `switch`
  // abaixo, numa posição fixa da árvore, de propósito: a transição `ativa`/`pausada` →
  // `encerrando` acontece no meio do gesto (`onPressIn` já disparou `iniciarEncerramento()`),
  // e se o anel estivesse dentro de um `case` diferente por estado ele desmontaria e remontaria
  // nesse instante — perdendo a animação em andamento e cortando o toque. Como `showEndRing`
  // é `true` nos três estados em sequência, o React mantém a mesma instância do componente.
  const showEndRing =
    state.status === 'ativa' || state.status === 'pausada' || state.status === 'encerrando';
  // Play/pause é toque único (não hold) — não precisa da mesma proteção contra remount a meio
  // de gesto que o anel de encerrar tem acima; fica fora do switch só por consistência de
  // layout (controle principal, sempre na mesma posição enquanto ativa/pausada).
  const showPlayPause = state.status === 'ativa' || state.status === 'pausada';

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
      // Pausar saiu daqui — virou o `PlayPauseButton` compartilhado (fora do switch, junto do
      // anel de encerrar). Só "Travar" continua como controle secundário deste estado.
      controls = (
        <ActionButton
          theme={theme}
          label="Travar"
          accessibilityLabel="Travar controles da tela"
          variant="outline"
          onPress={travar}
        />
      );
      break;

    case 'pausada':
      // T023: lembrete de pausa longa só pergunta "continuar pausado?" — nunca oferece um
      // atalho de encerrar aqui (regra de segurança nº 1). Quem quiser encerrar já tem o anel
      // de "segurar para encerrar" visível embaixo (`showEndRing` inclui "pausada"). "Retomar"
      // saiu daqui — virou o `PlayPauseButton` compartilhado (fora do switch).
      controls = state.lembretePausaLongaAtivo ? (
        <View
          style={{
            alignItems: 'center',
            gap: theme.spacing.sm,
            paddingVertical: theme.spacing.md,
            paddingHorizontal: theme.spacing.md,
            borderRadius: theme.radii.md,
            backgroundColor: theme.colors.surface,
            borderWidth: borderWidth(theme),
            borderColor: theme.colors.border,
          }}
        >
          <Text
            style={[
              textStyle(theme, 'bodySmall'),
              { color: theme.colors.ink, textAlign: 'center' },
            ]}
          >
            Pausa longa — ainda por aí? Continue pausado ou segure o anel abaixo para encerrar.
          </Text>
          <ActionButton
            theme={theme}
            label="Continuar pausado"
            accessibilityLabel="Continuar pausado e dispensar o lembrete"
            variant="outline"
            onPress={dispensarLembretePausaLonga}
          />
        </View>
      ) : null;
      break;

    case 'travada':
      // Destravar exige segurar (não toque único) — mesma regra de segurança do anel de
      // encerrar (constitution §4.6 "destravar também é segurando"), só que com o visual de
      // preenchimento (`HoldToFillButton`) em vez do anel — reservado só pra encerrar. Sem
      // estado intermediário "destravando" no reducer (`DESTRAVAR_HOLD_COMPLETO` é atômico),
      // por isso não passamos `onHoldStart`/`onHoldCancel` (o hook de hold já tem no-op default).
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
              Tela travada — segure para destravar
            </Text>
          </View>
          <HoldToFillButton
            label="Segure para destravar"
            accessibilityLabel="Segure para destravar a tela. Soltar antes do fim cancela."
            durationMs={settings.holdDurationMs}
            onHoldComplete={destravar}
          />
        </View>
      );
      break;

    case 'encerrando':
      // Nenhum controle extra aqui: o badge de status no topo já mostra "ENCERRANDO…" e o
      // próprio anel (renderizado abaixo, fora deste `switch`) já comunica visualmente que o
      // hold está em andamento. Mostrar Pausar/Travar/Retomar nesse instante sugeriria ações
      // possíveis que o reducer já não aceita mais neste estado.
      controls = null;
      break;

    case 'encerrada':
      // Alcançável de verdade agora (T021: completar o hold leva a `encerrada`). Sem navegação
      // pra fora desta tela — fora de escopo do T021; só o estado final, textual.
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
    <View
      onTouchStart={registrarInteracao}
      style={{ flex: 1, backgroundColor: theme.colors.background }}
    >
      <View
        style={{
          flex: 1,
          justifyContent: 'space-between',
          paddingHorizontal: theme.spacing.xl,
          paddingTop: theme.spacing['3xl'],
          // Soma o inset da barra de navegação/gestos do Android (edge-to-edge forçado desde o
          // SDK 57 — sem isso o "Segure para encerrar" fica encoberto pela barra do sistema) ao
          // padding mínimo do design system.
          paddingBottom: theme.spacing['2xl'] + insets.bottom,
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
          {persistError ? (
            <Text
              accessibilityLiveRegion="polite"
              style={[textStyle(theme, 'bodySmall'), { color: theme.colors.danger }]}
            >
              {`Aviso: não foi possível salvar a sessão (${persistError})`}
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

        <View style={{ gap: theme.spacing.md }}>
          {controls}
          {showPlayPause ? (
            <View style={{ alignItems: 'center' }}>
              <PlayPauseButton
                isPlaying={state.status === 'ativa'}
                onPress={state.status === 'ativa' ? pausar : retomar}
                accessibilityLabel={state.status === 'ativa' ? 'Pausar sessão' : 'Retomar sessão'}
              />
            </View>
          ) : null}
          {showEndRing ? (
            <HoldToConfirmRing
              label="Segure para encerrar"
              accessibilityLabel="Segure para encerrar a sessão. Soltar antes do fim cancela."
              durationMs={settings.holdDurationMs}
              onHoldStart={iniciarEncerramento}
              onHoldCancel={cancelarEncerramento}
              onHoldComplete={completarEncerramento}
            />
          ) : null}
        </View>
      </View>
    </View>
  );
}
