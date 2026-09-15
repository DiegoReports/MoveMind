// T033 — broadcast de métricas/estado no canal da sessão (plan §3.1 `session:{sessionId}`,
// eventos `metrics`/`state`). Best-effort (Supabase Broadcast não garante entrega) — quem
// assiste (T034, `amigo/[id].tsx`) tolera perder um evento, o próximo já corrige a UI dele.
// Broadcast, não Presence: por isso um canal SÓ, sem `config.presence`, diferente de
// `presence-service.ts` (que usa um canal por amizade).
import { supabase } from '@/lib/supabase';
import type { SessionMetrics } from './metrics-calculator';
import type { SessionStatus } from './state-machine';

export function sessionChannelName(sessionId: string): string {
  return `session:${sessionId}`;
}

export interface SessionBroadcastHandle {
  readonly sendMetrics: (metrics: SessionMetrics) => void;
  readonly sendState: (status: SessionStatus) => void;
  readonly stop: () => Promise<void>;
}

export interface WatchSessionBroadcastEvents {
  readonly onMetrics: (metrics: SessionMetrics) => void;
  readonly onState: (status: SessionStatus) => void;
}

export interface WatchSessionBroadcastHandle {
  readonly stop: () => void;
}

/**
 * Observa o canal da sessão de um amigo (T034) — nunca `send()`, só escuta. Não espera
 * `SUBSCRIBED` antes de devolver o handle (diferente de `startSessionBroadcast`): quem assiste
 * não tem nada pra fazer "depois de assinar" (não faz `send()` na sequência), só recebe o que
 * chegar; falhar em assinar já se resolve sozinho (nenhum evento chega).
 */
export function watchSessionBroadcast(
  sessionId: string,
  events: WatchSessionBroadcastEvents,
): WatchSessionBroadcastHandle {
  const channel = supabase.channel(sessionChannelName(sessionId));

  channel
    .on('broadcast', { event: 'metrics' }, ({ payload }: { payload: SessionMetrics }) => {
      events.onMetrics(payload);
    })
    .on('broadcast', { event: 'state' }, ({ payload }: { payload: { status: SessionStatus } }) => {
      events.onState(payload.status);
    })
    .subscribe();

  return {
    stop: () => {
      void supabase.removeChannel(channel);
    },
  };
}

export async function startSessionBroadcast(sessionId: string): Promise<SessionBroadcastHandle> {
  const channel = supabase.channel(sessionChannelName(sessionId));

  await new Promise<void>((resolve, reject) => {
    channel.subscribe((status: string) => {
      if (status === 'SUBSCRIBED') {
        resolve();
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        reject(new Error(`Não foi possível assinar o canal da sessão (${status}).`));
      }
    });
  });

  return {
    sendMetrics: (metrics) => {
      void channel.send({ type: 'broadcast', event: 'metrics', payload: metrics });
    },
    sendState: (status) => {
      void channel.send({ type: 'broadcast', event: 'state', payload: { status } });
    },
    stop: async () => {
      await supabase.removeChannel(channel);
    },
  };
}
