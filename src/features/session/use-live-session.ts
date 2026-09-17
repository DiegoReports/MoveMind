// Hook que junta a máquina de estados (state-machine.ts) com o serviço de métricas
// (metrics-service.ts) — plan §7 ("features/session/ guarda máquina de estados, hooks,
// métricas"). Nenhuma UI aqui: quem consome isso (T020) só chama as ações e lê `state`/`metrics`.
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';

import {
  createInitialIncentiveQueueState,
  incentiveQueueReducer,
  type IncentiveQueueState,
} from '@/features/incentives/incentive-queue';
import { startPresenceBroadcast } from '@/features/presence/presence-service';
import type { SessionMetrics } from '@/features/session/metrics-calculator';
import { startMetricsService, type MetricsServiceHandle } from '@/features/session/metrics-service';
import {
  startSessionBroadcast,
  type SessionBroadcastHandle,
} from '@/features/session/session-broadcast-service';
import { persistSession, upsertLiveSessionState } from '@/features/session/session-service';
import {
  createInitialSessionState,
  sessionReducer,
  type SessionState,
} from '@/features/session/state-machine';
import { supabase } from '@/lib/supabase';

const METRICAS_INICIAIS: SessionMetrics = {
  distanceMeters: 0,
  durationSeconds: 0,
  paceSecondsPerKm: null,
};

/**
 * Tempo de inatividade até a trava automática da tela, em ms. T024 (limiares configuráveis)
 * vai sobrescrever isso via parâmetro do hook, importando esta constante como valor inicial —
 * mesmo espírito de `DEFAULT_HOLD_DURATION_MS` em `hold-to-confirm-ring.tsx`.
 */
export const DEFAULT_AUTO_TRAVA_TIMEOUT_MS = 30_000;

/** Quanto tempo "parado" (ver `metrics-service.ts#DEFAULT_STOPPED_SPEED_MPS`) até a auto-pausa
 * (T023, plan §5 "~5-8s"). T024 vai querer tornar isto configurável, mesmo espírito de
 * `DEFAULT_AUTO_TRAVA_TIMEOUT_MS`. */
export const DEFAULT_AUTO_PAUSA_TIMEOUT_MS = 6_000;

/**
 * Janela de "aquecimento" do GPS ao entrar em "ativa" (mount, RETOMAR, DESTRAVAR_HOLD_COMPLETO):
 * enquanto ela não passa, um sinal "parado" (`onStillnessChange(true)`) não arma o timer de
 * auto-pausa, mesmo que `metrics-service.ts` já esteja reportando "parado" (bug de campo: em
 * Android real, as primeiras amostras de `watchPositionAsync` costumam vir com
 * `coords.speed === null` — que `metrics-service.ts` trata, corretamente e de propósito, como
 * "parado" — mesmo com o usuário já se movendo, porque o GPS ainda não tem um fix com Doppler
 * suficiente pra calcular velocidade). Não altera o contrato de `metrics-service.ts` (que
 * continua conservador de propósito para sinal perdido no MEIO da sessão) — só atrasa quando o
 * hook passa a AGIR sobre esse sinal.
 */
export const DEFAULT_AUTO_PAUSA_WARMUP_MS = 10_000;

/** Quanto tempo pausada até o lembrete de pausa longa perguntar se quer encerrar (T023, plan
 * §5 "10min") — nunca encerra sozinho, só liga a flag `lembretePausaLongaAtivo`. */
export const DEFAULT_PAUSA_LONGA_LEMBRETE_MS = 600_000;

/** Limiares configuráveis da sessão (T024 — Configurações). Cada campo tem um default (as
 * constantes `DEFAULT_*` acima) — quem não passa nada continua no mesmo comportamento de
 * antes de existir a T024. */
export interface UseLiveSessionOptions {
  readonly autoTravaTimeoutMs?: number;
  readonly autoPausaTimeoutMs?: number;
  readonly autoPausaWarmupMs?: number;
  readonly pausaLongaLembreteMs?: number;
  /** Id da sessão (T026 gera no cliente) e modalidade escolhida — sem os dois, T025 não tenta
   * persistir ao encerrar (plumbing incompleto é no-op seguro, não um erro). */
  readonly id?: string;
  readonly activityType?: string;
}

export interface UseLiveSessionResult {
  readonly state: SessionState;
  readonly metrics: SessionMetrics;
  /** Erro do serviço de métricas (ex.: permissão de localização negada) — best-effort: a
   * sessão em si continua funcionando pelo reducer mesmo sem métricas de GPS. */
  readonly metricsError: string | null;
  /** Erro ao persistir a sessão em `sessions` (T025) — best-effort: a sessão já terminou
   * (`state.status === 'encerrada'`) mesmo se a gravação falhar (ex.: sem rede). */
  readonly persistError: string | null;
  /** Erro ao manter a linha "viva" em `sessions` durante o treino (`upsertLiveSessionState`,
   * T044) — best-effort: a sessão local continua funcionando mesmo se isso falhar, mas SEM essa
   * linha a RLS/Realtime Authorization do canal `session:{id}` e a RLS de incentivos rejeitam
   * tudo (ver comentário no efeito correspondente). Bug de campo (T047): esse erro era
   * descartado em silêncio — nunca chegava a esta tela nem à do amigo que observa. */
  readonly sessionRowError: string | null;
  readonly iniciar: () => void;
  readonly pausar: () => void;
  readonly retomar: () => void;
  readonly travar: () => void;
  readonly destravar: () => void;
  readonly iniciarEncerramento: () => void;
  readonly cancelarEncerramento: () => void;
  readonly completarEncerramento: () => void;
  /** Chamar a cada interação do usuário na tela enquanto a sessão está "ativa" — reinicia a
   * contagem de inatividade até a trava automática. Fora de "ativa" é no-op seguro. */
  readonly registrarInteracao: () => void;
  /** Desliga o lembrete de pausa longa (`state.lembretePausaLongaAtivo`) sem sair de "pausada"
   * — "continuar pausado", nunca encerra sozinho. */
  readonly dispensarLembretePausaLonga: () => void;
  /** Fila de recepção de incentivos (T038, plan §2.1/§6) — `current` é o que deveria estar
   * tocando agora (frescor já aplicado), `pending` aguarda a vez. A reprodução em si (TTS/som/
   * voz) fica fora deste hook, ver `features/incentives/use-incentive-playback.ts` (T039). */
  readonly incentiveQueue: IncentiveQueueState;
  /** Chamar quando o item `incentiveQueue.current` termina de tocar — promove o próximo da
   * fila (reavaliando o frescor dele nesse instante). */
  readonly notifyIncentivePlaybackFinished: () => void;
}

export function useLiveSession(options: UseLiveSessionOptions = {}): UseLiveSessionResult {
  const {
    autoTravaTimeoutMs = DEFAULT_AUTO_TRAVA_TIMEOUT_MS,
    autoPausaTimeoutMs = DEFAULT_AUTO_PAUSA_TIMEOUT_MS,
    autoPausaWarmupMs = DEFAULT_AUTO_PAUSA_WARMUP_MS,
    pausaLongaLembreteMs = DEFAULT_PAUSA_LONGA_LEMBRETE_MS,
    id,
    activityType,
  } = options;

  const [state, dispatch] = useReducer(sessionReducer, undefined, createInitialSessionState);
  const [metrics, setMetrics] = useState<SessionMetrics>(METRICAS_INICIAIS);
  const [metricsError, setMetricsError] = useState<string | null>(null);
  const [persistError, setPersistError] = useState<string | null>(null);
  const [sessionRowError, setSessionRowError] = useState<string | null>(null);
  const [incentiveQueue, dispatchIncentiveQueue] = useReducer(
    incentiveQueueReducer,
    undefined,
    createInitialIncentiveQueueState,
  );

  // Defesa em profundidade (revisão de segurança pós-T038): o canal `session:{sessionId}` não
  // tem Realtime Authorization própria — em tese, qualquer usuário autenticado que descubra o
  // `sessionId` poderia forjar um evento `incentive` direto no canal, sem passar pelo insert em
  // `incentives` (onde a RLS de verdade mora). Confirmar `recipientId === próprio usuário` aqui
  // não fecha essa brecha (a fonte da verdade continua sendo a RLS/arquitetura do canal — ver
  // decisão registrada na spec), mas evita pelo menos o caso mais barato de forjar: mandar um
  // payload com `recipientId` de outra pessoa esperando que o cliente errado o processe.
  const ownUserIdRef = useRef<string | null>(null);
  useEffect(() => {
    let cancelado = false;
    supabase.auth
      .getUser()
      .then(({ data }) => {
        if (!cancelado) ownUserIdRef.current = data.user?.id ?? null;
      })
      .catch(() => {
        // Fail-closed: enquanto `ownUserIdRef.current` for null, `onIncentive` (abaixo) descarta
        // tudo — mesmo espírito de `use-auth-session.ts` ("sem confirmar, trata como não
        // autenticado").
      });
    return () => {
      cancelado = true;
    };
  }, []);

  // O callback de localização é assíncrono e roda várias vezes ao longo da vida do
  // componente; sem essa ref, `getSessionStatus` ficaria preso no status do primeiro render.
  // Atualizada em efeito (não durante o render) — mutar ref no corpo do render não é seguro.
  const statusRef = useRef(state.status);
  useEffect(() => {
    statusRef.current = state.status;
  }, [state.status]);

  // Mesmo motivo do `statusRef` acima, mas para `metrics` — usado pelo broadcast da sessão
  // (T033) para mandar a leitura atual assim que o canal termina de assinar (a assinatura é
  // assíncrona; sem isso, uma métrica/status que mudou enquanto o canal ainda assinava se perderia).
  const metricsRef = useRef(metrics);
  useEffect(() => {
    metricsRef.current = metrics;
  }, [metrics]);

  // Timer de auto-trava (T022): conta inatividade só enquanto "ativa" — reducer é puro e não
  // tem timers reais (ver comentário no topo de state-machine.ts), então o timer mora aqui.
  const autoTravaTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const limparTimerAutoTrava = useCallback(() => {
    if (autoTravaTimerRef.current !== null) {
      clearTimeout(autoTravaTimerRef.current);
      autoTravaTimerRef.current = null;
    }
  }, []);

  const agendarAutoTrava = useCallback(() => {
    limparTimerAutoTrava();
    autoTravaTimerRef.current = setTimeout(() => {
      dispatch({ type: 'AUTO_TRAVA_DISPARADA' });
    }, autoTravaTimeoutMs);
  }, [autoTravaTimeoutMs, limparTimerAutoTrava]);

  // Marca quando a sessão entrou em "ativa" pela última vez — usado por `handleStillnessChange`
  // (abaixo) pra dar uma janela de aquecimento ao GPS (T023 fix). Vive no mesmo efeito da
  // auto-trava de propósito: os gatilhos que importam pro aquecimento (mount, RETOMAR,
  // DESTRAVAR_HOLD_COMPLETO) são exatamente os mesmos que já fazem esse efeito reagendar a
  // auto-trava — não precisa de um segundo efeito.
  const ativaEnteredAtRef = useRef<number | null>(null);

  // Só depende de `state.status` (não de cada toque) — reagenda ao entrar em "ativa" (mount,
  // RETOMAR, DESTRAVAR_HOLD_COMPLETO) e cancela ao sair. `registrarInteracao` reinicia a
  // contagem por fora, sem passar por aqui, por isso não precisa entrar nas deps.
  useEffect(() => {
    if (state.status !== 'ativa') {
      limparTimerAutoTrava();
      return;
    }
    ativaEnteredAtRef.current = Date.now();
    agendarAutoTrava();
    return limparTimerAutoTrava;
  }, [state.status, agendarAutoTrava, limparTimerAutoTrava]);

  // Ref-based: só reagenda o timeout, não despacha nada — chamar isto não causa re-render
  // (mesmo padrão de `statusRef` já usado no hook para evitar closures velhas).
  const registrarInteracao = useCallback(() => {
    if (statusRef.current === 'ativa') {
      agendarAutoTrava();
    }
  }, [agendarAutoTrava]);

  // Timer de auto-pausa (T023): dispara depois de `DEFAULT_AUTO_PAUSA_TIMEOUT_MS` de "parado"
  // contínuo. Diferente da auto-trava (que reseta a cada toque), aqui o sinal chega repetido
  // a cada amostra de GPS (~2s) enquanto o atleta está parado — por isso só a BORDA DE SUBIDA
  // (primeira amostra "parado" depois de uma "em movimento") agenda o timer; amostras "parado"
  // repetidas não reiniciam a contagem, senão ela nunca completaria.
  const autoPausaTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const limparTimerAutoPausa = useCallback(() => {
    if (autoPausaTimerRef.current !== null) {
      clearTimeout(autoPausaTimerRef.current);
      autoPausaTimerRef.current = null;
    }
  }, []);

  const handleStillnessChange = useCallback(
    (isStopped: boolean) => {
      if (statusRef.current !== 'ativa') return;

      // Janela de aquecimento do GPS (T023 fix, bug de campo): as primeiras amostras de uma
      // sessão real em Android costumam vir sem leitura de velocidade confiável, o que
      // `metrics-service.ts` reporta como "parado" de propósito (conservador) — mas ainda não é
      // um sinal confiável de que o atleta está realmente parado. Ignora esse sinal até a janela
      // passar, sem alterar o timer (ele simplesmente nunca é armado por um sinal "de dentro" do
      // aquecimento).
      const enteredAt = ativaEnteredAtRef.current;
      if (enteredAt !== null && Date.now() - enteredAt < autoPausaWarmupMs) {
        return;
      }

      if (!isStopped) {
        limparTimerAutoPausa();
        return;
      }
      if (autoPausaTimerRef.current === null) {
        autoPausaTimerRef.current = setTimeout(() => {
          autoPausaTimerRef.current = null;
          dispatch({ type: 'AUTO_PAUSA_DISPARADA' });
        }, autoPausaTimeoutMs);
      }
    },
    [autoPausaTimeoutMs, autoPausaWarmupMs, limparTimerAutoPausa],
  );

  // Rede de segurança: cancela o timer de auto-pausa pendente ao sair de "ativa" por qualquer
  // outro caminho (pausar/travar/encerrar manuais) e no unmount.
  useEffect(() => {
    if (state.status !== 'ativa') {
      limparTimerAutoPausa();
    }
    return limparTimerAutoPausa;
  }, [state.status, limparTimerAutoPausa]);

  // Timer do lembrete de pausa longa (T023): conta `DEFAULT_PAUSA_LONGA_LEMBRETE_MS` a partir
  // de quando entra em "pausada" (manual ou auto) — só liga a flag `lembretePausaLongaAtivo`,
  // nunca encerra sozinho (regra de segurança nº 1). Reagenda ao reentrar em "pausada" e
  // cancela ao sair (RETOMAR já limpa a flag no reducer).
  const pausaLongaTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const limparTimerPausaLonga = useCallback(() => {
    if (pausaLongaTimerRef.current !== null) {
      clearTimeout(pausaLongaTimerRef.current);
      pausaLongaTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (state.status !== 'pausada') {
      limparTimerPausaLonga();
      return;
    }
    limparTimerPausaLonga();
    pausaLongaTimerRef.current = setTimeout(() => {
      dispatch({ type: 'LEMBRETE_PAUSA_LONGA_DISPARADO' });
    }, pausaLongaLembreteMs);
    return limparTimerPausaLonga;
  }, [state.status, pausaLongaLembreteMs, limparTimerPausaLonga]);

  const dispensarLembretePausaLonga = useCallback(
    () => dispatch({ type: 'LEMBRETE_PAUSA_LONGA_DISPENSADO' }),
    [],
  );

  const notifyIncentivePlaybackFinished = useCallback(
    () => dispatchIncentiveQueue({ type: 'PLAYBACK_FINISHED', now: Date.now() }),
    [],
  );

  // Persistência ao encerrar (T025): dispara uma única vez, ao alcançar "encerrada" (estado
  // terminal do reducer — não tem como voltar nem repetir a transição). Sem `id`/`activityType`
  // (plumbing incompleto, ex.: hook usado fora do fluxo normal de Início→Sessão) é no-op seguro,
  // não um erro — a sessão já terminou de qualquer forma.
  const persistedRef = useRef(false);
  useEffect(() => {
    if (state.status !== 'encerrada' || persistedRef.current) return;
    if (!id || !activityType) return;

    persistedRef.current = true;
    persistSession({ id, activityType, metrics }).catch((erro: unknown) => {
      setPersistError(erro instanceof Error ? erro.message : String(erro));
    });
  }, [state.status, id, activityType, metrics]);

  // Estado vivo em `sessions` (T044): mantém `sessions.state` sincronizado com o reducer local a
  // cada mudança de status, não só ao encerrar (persistSession, acima). Achado durante a
  // implementação: sem uma linha viva em `sessions`, a RLS/Realtime Authorization do canal
  // `session:{id}` (metrics/state) e a RLS de incentivos rejeitam TUDO — ambas exigem que já
  // exista essa linha (a de incentivos exige `state = 'ativa'`).
  //
  // T047 (bug de campo) — a corrida com o efeito de broadcast abaixo era só "considerada
  // aceitável" (comentário antigo), mas não havia NENHUM retry se ela desse errado: o efeito de
  // broadcast só tenta assinar uma vez, então se a linha de `sessions` ainda não existisse
  // naquele instante, quem observa a sessão (`amigo/[id].tsx`) ficava preso em "Conectando…"
  // pro resto do treino, sem erro nenhum (negação de RLS em Realtime Authorization é silenciosa).
  // `sessionRowReadyRef` guarda a Promise da PRIMEIRA tentativa (sempre resolvida, nunca
  // rejeitada) — o efeito de broadcast espera por ela antes de sequer assinar o canal.
  const sessionRowReadyRef = useRef<Promise<void> | null>(null);

  useEffect(() => {
    if (!id || !activityType || state.status === 'encerrada') return;

    const tentativa = upsertLiveSessionState({ id, activityType, status: state.status })
      .then(() => {
        setSessionRowError(null);
      })
      .catch((erro: unknown) => {
        // Best-effort — mesmo espírito da presença logo abaixo: falhar aqui não trava o treino
        // localmente, mas agora fica visível (T047) em vez de silencioso.
        setSessionRowError(erro instanceof Error ? erro.message : String(erro));
      });

    if (sessionRowReadyRef.current === null) {
      sessionRowReadyRef.current = tentativa;
    }
  }, [id, activityType, state.status]);

  // Presença "treinando agora" (T030): transmite só enquanto "ativa", com id/activityType
  // prontos. Best-effort — diferente de métricas (nunca perdidas), presença é só a lista de
  // "quem está treinando agora" dos amigos; falhar não afeta o treino em si.
  useEffect(() => {
    if (state.status !== 'ativa' || !id || !activityType) return;

    let cancelado = false;
    let handle: { stop: () => Promise<void> } | null = null;

    startPresenceBroadcast({ activityType, sessionId: id })
      .then((iniciado) => {
        if (cancelado) {
          void iniciado.stop();
          return;
        }
        handle = iniciado;
      })
      .catch(() => {
        // Best-effort — sem retry/erro exposto (ver comentário acima).
      });

    return () => {
      cancelado = true;
      void handle?.stop();
    };
  }, [state.status, id, activityType]);

  // Broadcast de métricas/estado no canal da sessão (T033): diferente da presença (só existe
  // em "ativa"), quem assiste (T034, `amigo/[id].tsx`) precisa ver TODAS as transições — plan
  // §3.1, evento `state` "atleta → inscritos (ativo/pausado/encerrado)" — então o canal fica de
  // pé pela vida inteira do hook a partir do momento em que há `id`, não só enquanto "ativa".
  const sessionBroadcastRef = useRef<SessionBroadcastHandle | null>(null);

  useEffect(() => {
    if (!id) return;

    let cancelado = false;
    // T047 — espera a linha de `sessions` existir (ou pelo menos a primeira tentativa ter
    // terminado, com sucesso ou não) antes de assinar. Sem `id`/`activityType` prontos o efeito
    // acima nunca roda, então `sessionRowReadyRef.current` fica `null` — nesse caso não há nada
    // pra esperar, segue direto (mesmo comportamento de antes pro caso "plumbing incompleto").
    const pronto = sessionRowReadyRef.current ?? Promise.resolve();

    pronto
      .then(() => {
        if (cancelado) return null;
        return startSessionBroadcast(id, {
          onIncentive: (payload) => {
            if (payload.recipientId !== ownUserIdRef.current) return;
            dispatchIncentiveQueue({ type: 'RECEIVED', incentive: payload, now: Date.now() });
          },
          // T044 — o broadcast do Supabase não tem replay/buffer do servidor: um evento `state`/
          // `metrics` perdido numa queda de rede só é corrigido reenviando ativamente ao reconectar.
          onResubscribed: () => {
            sessionBroadcastRef.current?.sendState(statusRef.current);
            sessionBroadcastRef.current?.sendMetrics(metricsRef.current);
          },
        });
      })
      .then((iniciado) => {
        if (!iniciado) return;
        if (cancelado) {
          void iniciado.stop();
          return;
        }
        sessionBroadcastRef.current = iniciado;
        // Assinar é assíncrono — manda o status/métricas atuais assim que o canal fica pronto,
        // senão uma transição que já aconteceu enquanto o canal ainda assinava se perderia.
        iniciado.sendState(statusRef.current);
        iniciado.sendMetrics(metricsRef.current);
      })
      .catch(() => {
        // Best-effort — mesmo espírito da presença: falhar aqui não trava o treino do atleta.
      });

    return () => {
      cancelado = true;
      void sessionBroadcastRef.current?.stop();
      sessionBroadcastRef.current = null;
    };
  }, [id]);

  useEffect(() => {
    sessionBroadcastRef.current?.sendState(state.status);
  }, [state.status]);

  useEffect(() => {
    sessionBroadcastRef.current?.sendMetrics(metrics);
  }, [metrics]);

  useEffect(() => {
    dispatch({ type: 'INICIAR' });

    let handle: MetricsServiceHandle | null = null;
    let desmontado = false;

    startMetricsService({
      getSessionStatus: () => statusRef.current,
      onMetricsUpdate: (novasMetricas) => {
        if (!desmontado) setMetrics(novasMetricas);
      },
      onStillnessChange: handleStillnessChange,
    })
      .then((servicoIniciado) => {
        if (desmontado) {
          servicoIniciado.stop();
          return;
        }
        handle = servicoIniciado;
      })
      .catch((erro: unknown) => {
        if (!desmontado) {
          setMetricsError(erro instanceof Error ? erro.message : String(erro));
        }
      });

    return () => {
      desmontado = true;
      handle?.stop();
    };
    // `handleStillnessChange` é estável (useCallback só depende de `limparTimerAutoPausa`, que
    // por sua vez tem deps `[]`) — incluí-la aqui não muda o comportamento de "só monta uma vez".
  }, [handleStillnessChange]);

  const iniciar = useCallback(() => dispatch({ type: 'INICIAR' }), []);
  const pausar = useCallback(() => dispatch({ type: 'PAUSAR' }), []);
  const retomar = useCallback(() => dispatch({ type: 'RETOMAR' }), []);
  const travar = useCallback(() => dispatch({ type: 'TRAVAR' }), []);
  const destravar = useCallback(() => dispatch({ type: 'DESTRAVAR_HOLD_COMPLETO' }), []);
  const iniciarEncerramento = useCallback(() => dispatch({ type: 'ENCERRAR_HOLD_INICIADO' }), []);
  const cancelarEncerramento = useCallback(() => dispatch({ type: 'ENCERRAR_HOLD_CANCELADO' }), []);
  const completarEncerramento = useCallback(() => dispatch({ type: 'ENCERRAR_HOLD_COMPLETO' }), []);

  return {
    state,
    metrics,
    metricsError,
    persistError,
    sessionRowError,
    iniciar,
    pausar,
    retomar,
    travar,
    destravar,
    iniciarEncerramento,
    cancelarEncerramento,
    completarEncerramento,
    registrarInteracao,
    dispensarLembretePausaLonga,
    incentiveQueue,
    notifyIncentivePlaybackFinished,
  };
}
