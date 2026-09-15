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

export interface UseFriendSessionResult {
  /** `null` até a presença do amigo revelar uma sessão pela primeira vez. */
  readonly sessionId: string | null;
  readonly activityType: string | null;
  /** `null` até chegar o primeiro evento `state` do canal da sessão. */
  readonly status: SessionStatus | null;
  /** `null` até chegar o primeiro evento `metrics` do canal da sessão. */
  readonly metrics: SessionMetrics | null;
}

export function useFriendSession(friendId: string): UseFriendSessionResult {
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [activityType, setActivityType] = useState<string | null>(null);
  const [status, setStatus] = useState<SessionStatus | null>(null);
  const [metrics, setMetrics] = useState<SessionMetrics | null>(null);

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
    if (!sessionId) return;

    const handle = watchSessionBroadcast(sessionId, {
      onMetrics: setMetrics,
      onState: setStatus,
    });
    return handle.stop;
  }, [sessionId]);

  return { sessionId, activityType, status, metrics };
}
