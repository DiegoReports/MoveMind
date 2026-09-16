// T033 — broadcast de métricas/estado no canal da sessão (plan §3.1 `session:{sessionId}`,
// eventos `metrics`/`state`). Best-effort (Supabase Broadcast não garante entrega) — quem
// assiste (T034, `amigo/[id].tsx`) tolera perder um evento, o próximo já corrige a UI dele.
// Broadcast, não Presence: por isso um canal SÓ, sem `config.presence`, diferente de
// `presence-service.ts` (que usa um canal por amizade).
//
// T038 — o mesmo canal ganha o evento `incentive` (torcedor → atleta, plan §3.1). Estende
// `startSessionBroadcast` com um parâmetro `events.onIncentive` opcional em vez de abrir uma
// segunda assinatura: o canal já fica de pé a vida inteira do hook (`use-live-session.ts`) a
// partir de quando há `id`; duplicar a assinatura só para ouvir `incentive` seria redundante.
// `watchSessionBroadcast` (quem OBSERVA a sessão de um amigo) não ganha esse evento — quem
// assiste a sessão de um amigo nunca recebe incentivo dela, só quem está treinando.
//
// CORREÇÃO (revisão de segurança pós-T042): o canal usa `config: { private: true }` — exigido
// pela migração `20260915153000_realtime_authorization_session_channel.sql` (Realtime
// Authorization via RLS em `realtime.messages`). Sem isso, mensagens não passam pela RLS
// (canal "não-privado" usa o pub-sub efêmero antigo, sem checagem nenhuma) e o evento
// `incentive` — que só o trigger `public.broadcast_incentive` consegue inserir agora — nem
// chegaria aos assinantes. `metrics`/`state` continuam sendo `channel.send()` do próprio
// cliente (RLS permite só o atleta, só esses dois eventos, no seu próprio tópico); `incentive`
// nunca é enviado pelo cliente — só recebido, sempre vindo do trigger.
import { supabase } from '@/lib/supabase';
import {
  toIncentiveBroadcastPayload,
  type IncentiveBroadcastPayload,
  type IncentiveDatabaseBroadcastEnvelope,
} from '@/features/incentives/incentive-types';
import type { SessionMetrics } from './metrics-calculator';
import type { SessionStatus } from './state-machine';

export function sessionChannelName(sessionId: string): string {
  return `session:${sessionId}`;
}

/** Todo canal `session:{sessionId}` é privado (Realtime Authorization) — única implementação,
 * usada tanto por quem envia (`startSessionBroadcast`) quanto por quem observa
 * (`watchSessionBroadcast`). */
function privateChannelOptions() {
  return { config: { private: true } };
}

export interface SessionBroadcastHandle {
  readonly sendMetrics: (metrics: SessionMetrics) => void;
  readonly sendState: (status: SessionStatus) => void;
  readonly stop: () => Promise<void>;
}

export interface StartSessionBroadcastEvents {
  readonly onIncentive?: (payload: IncentiveBroadcastPayload) => void;
  /**
   * T044 — chamado em todo `SUBSCRIBED` DEPOIS do primeiro (nunca no primeiro, que já resolve a
   * promise inicial retornada por `startSessionBroadcast`). Existe porque o broadcast do
   * Supabase não tem replay/buffer do servidor — um evento `state`/`metrics` perdido numa queda
   * de rede só é corrigido se alguém reenviar ativamente ao reconectar (ver
   * `use-live-session.ts`, que usa isto para reenviar o status/métricas atuais).
   */
  readonly onResubscribed?: () => void;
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
  const channel = supabase.channel(sessionChannelName(sessionId), privateChannelOptions());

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

export async function startSessionBroadcast(
  sessionId: string,
  events: StartSessionBroadcastEvents = {},
): Promise<SessionBroadcastHandle> {
  const channel = supabase.channel(sessionChannelName(sessionId), privateChannelOptions());

  if (events.onIncentive) {
    // "Broadcast from Database" (trigger `public.broadcast_incentive`) — o payload chega
    // envelopado (`{record, old_record, operation, table, schema}`), não flat; achatamos aqui
    // pra `IncentiveBroadcastPayload` antes de repassar (ver `incentive-types.ts`).
    channel.on(
      'broadcast',
      { event: 'incentive' },
      ({ payload }: { payload: IncentiveDatabaseBroadcastEnvelope }) => {
        events.onIncentive?.(toIncentiveBroadcastPayload(payload));
      },
    );
  }

  let resolved = false;

  await new Promise<void>((resolve, reject) => {
    channel.subscribe((status: string) => {
      if (status === 'SUBSCRIBED') {
        if (resolved) {
          events.onResubscribed?.();
          return;
        }
        resolved = true;
        resolve();
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        if (!resolved) {
          reject(new Error(`Não foi possível assinar o canal da sessão (${status}).`));
        }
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
