// T034 — hook que resolve a sessão ATIVA de um amigo a partir da presença (T030) e assina o
// canal dessa sessão (T033) para métricas/estado ao vivo (spec C11: nome[na tela]/modalidade/
// métricas). A presença só existe enquanto o amigo está "ativa" (ver presence-service.ts) — uma
// vez descoberto um `sessionId`, o hook continua ouvindo o canal da PRÓPRIA sessão (que
// transmite TODAS as transições, inclusive "encerrada" — T033) mesmo que a presença pare (ex.:
// amigo pausa); só troca de canal se a presença revelar um `sessionId` DIFERENTE (nova sessão).
import { useEffect, useRef, useState } from 'react';

import { watchFriendPresence } from '@/features/presence/presence-service';
import type { SessionMetrics } from '@/features/session/metrics-calculator';
import { watchSessionBroadcast } from '@/features/session/session-broadcast-service';
import type { SessionStatus } from '@/features/session/state-machine';

/**
 * Tempo esperando o primeiro `state`/`metrics` do canal da sessão (com o canal já `SUBSCRIBED`
 * ou não) antes de mostrar uma dica de "demorando mais que o esperado" (T047 — bug de campo).
 * Cobre o caso mais provável de trava silenciosa: negação de RLS em Realtime Authorization não
 * gera `CHANNEL_ERROR` nenhum, só o canal nunca entrega nada — sem esta dica, a tela ficava
 * presa em "Conectando…" pra sempre, sem nenhum sinal de que algo está errado.
 */
export const DEFAULT_CONNECT_HINT_TIMEOUT_MS = 8_000;

export interface UseFriendSessionOptions {
  readonly connectHintTimeoutMs?: number;
}

export interface UseFriendSessionResult {
  /** `null` até a presença do amigo revelar uma sessão pela primeira vez. */
  readonly sessionId: string | null;
  readonly activityType: string | null;
  /** `null` até chegar o primeiro evento `state` do canal da sessão. */
  readonly status: SessionStatus | null;
  /** `null` até chegar o primeiro evento `metrics` do canal da sessão. */
  readonly metrics: SessionMetrics | null;
  /** Mensagem quando a assinatura do canal da sessão falha (`CHANNEL_ERROR`/`TIMED_OUT`) — `null`
   * enquanto tudo está bem. Bug de campo (T047): antes disso não existia NENHUM jeito de saber
   * se a assinatura funcionou; a tela ficava presa em "Conectando…" sem explicação nenhuma. */
  readonly channelError: string | null;
  /** `true` quando `sessionId` já existe (assinatura em curso) mas nenhum `state`/`metrics`
   * chegou depois de `connectHintTimeoutMs` — cobre o caso em que o canal assina normalmente
   * (`SUBSCRIBED`, sem `channelError`) mas a RLS nega em silêncio (ver comentário da constante
   * acima). */
  readonly isTakingTooLong: boolean;
}

export function useFriendSession(
  friendId: string,
  options: UseFriendSessionOptions = {},
): UseFriendSessionResult {
  const { connectHintTimeoutMs = DEFAULT_CONNECT_HINT_TIMEOUT_MS } = options;

  const [sessionId, setSessionId] = useState<string | null>(null);
  const [activityType, setActivityType] = useState<string | null>(null);
  const [status, setStatus] = useState<SessionStatus | null>(null);
  const [metrics, setMetrics] = useState<SessionMetrics | null>(null);
  const [channelError, setChannelError] = useState<string | null>(null);
  const [isTakingTooLong, setIsTakingTooLong] = useState(false);

  // Só o `watchFriendPresence` (efeito abaixo) escreve aqui — guarda o último `sessionId`
  // conhecido pra decidir se um novo payload de presença é "a mesma sessão" (ignora) ou "uma
  // sessão nova" (troca), sem precisar do `sessionId` do estado como dependência do efeito.
  const sessionIdRef = useRef<string | null>(null);

  useEffect(() => {
    const handle = watchFriendPresence(friendId, (payload) => {
      if (payload && payload.sessionId !== sessionIdRef.current) {
        sessionIdRef.current = payload.sessionId;
        setSessionId(payload.sessionId);
        setActivityType(payload.activityType);
      }
    });
    return handle.stop;
  }, [friendId]);

  useEffect(() => {
    // Reseta o erro do canal ANTERIOR ao trocar de sessionId (nova assinatura, novo começo) —
    // sem isso, um channelError de uma sessão anterior ficaria pendurado indefinidamente numa
    // sessão nova que nunca teve erro nenhum (nem todo re-subscribe dispara `onSubscribed` logo).
    // eslint-disable-next-line react-hooks/set-state-in-effect -- ver comentário acima
    setChannelError(null);
    if (!sessionId) return;

    const handle = watchSessionBroadcast(sessionId, {
      onMetrics: setMetrics,
      onState: setStatus,
      onSubscribed: (subStatus, error) => {
        if (subStatus === 'SUBSCRIBED') {
          setChannelError(null);
        } else if (subStatus === 'CHANNEL_ERROR' || subStatus === 'TIMED_OUT') {
          setChannelError(error?.message ?? `Não foi possível conectar (${subStatus}).`);
        }
      },
    });
    return handle.stop;
  }, [sessionId]);

  // Dica de "demorando" (T047): só arma o timer enquanto há `sessionId` MAS ainda não chegou
  // nenhum `status` — assim que `status` deixa de ser `null` (ou `sessionId` muda/some), este
  // efeito roda de novo, e a limpeza da rodada anterior cancela o timer pendente antes que ele
  // tenha chance de disparar tarde demais (ele NÃO se autocancela sozinho só por `status` mudar
  // num efeito separado — precisa ser o mesmo efeito pra cleanup funcionar).
  useEffect(() => {
    if (!sessionId || status !== null) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- ver comentário acima do efeito
      setIsTakingTooLong(false);
      return;
    }

    const timer = setTimeout(() => {
      setIsTakingTooLong(true);
    }, connectHintTimeoutMs);

    return () => clearTimeout(timer);
  }, [sessionId, status, connectHintTimeoutMs]);

  return { sessionId, activityType, status, metrics, channelError, isTakingTooLong };
}
