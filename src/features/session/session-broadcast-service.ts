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
  /**
   * T047 (bug de campo) — status da assinatura do canal (`SUBSCRIBED`/`CHANNEL_ERROR`/
   * `TIMED_OUT`/`CLOSED`). Antes, `watchSessionBroadcast` não tinha NENHUM jeito de saber se a
   * assinatura de quem observa funcionou — só falhar em silêncio se não desse certo. Um
   * observador que entra DEPOIS do canal já ter assinado recebe o último status conhecido na
   * hora (mesmo espírito do fan-out de `onMetrics`/`onState`).
   */
  readonly onSubscribed?: (status: string, error?: Error) => void;
}

export interface WatchSessionBroadcastHandle {
  readonly stop: () => void;
}

interface SessionBroadcastRegistryEntry {
  readonly channel: ReturnType<typeof supabase.channel>;
  readonly listeners: Set<WatchSessionBroadcastEvents>;
  /** Último status de assinatura conhecido (T047) — `null` até o primeiro `subscribe()`
   * responder. Replicado pra observadores que entram depois (ver `watchSessionBroadcast`). */
  lastStatus: string | null;
  lastError: Error | undefined;
}

/**
 * Registro compartilhado por tópico (module-level) — mesma correção de campo (T043) aplicada em
 * `presence-service.ts#friendPresenceRegistry`, adaptada aqui. Diferente de presence, dois
 * observadores independentes do MESMO `sessionId` não CRASHAM (o guard de `.on()` da lib só
 * cobre `presence`/`postgres_changes`, não `broadcast`) — mas o bug real é mais sutil: como
 * `removeChannel()` derruba o canal de verdade, quem chamasse `stop()` primeiro derrubava o
 * canal por baixo do outro observador, que ficava com uma referência morta e parava de receber
 * `metrics`/`state` silenciosamente (sem erro, sem log). Com o registro, o canal só é removido
 * quando o último observador chama `stop()`.
 */
const sessionBroadcastRegistry = new Map<string, SessionBroadcastRegistryEntry>();

/**
 * Só para testes — limpa o registro sem chamar `removeChannel` nos canais que sobraram (mesmo
 * motivo/padrão de `presence-service.ts#__resetFriendPresenceRegistryForTests`). Nunca chamado
 * em código de produção.
 */
export function __resetSessionBroadcastRegistryForTests(): void {
  sessionBroadcastRegistry.clear();
}

/**
 * Observa o canal da sessão de um amigo (T034) — nunca `send()`, só escuta. Não espera
 * `SUBSCRIBED` antes de devolver o handle (diferente de `startSessionBroadcast`): quem assiste
 * não tem nada pra fazer "depois de assinar" (não faz `send()` na sequência), só recebe o que
 * chegar; falhar em assinar já se resolve sozinho (nenhum evento chega). Múltiplos observadores
 * do mesmo `sessionId` dividem uma única assinatura real (ver `sessionBroadcastRegistry` acima)
 * — sem replay: um observador tardio só recebe eventos futuros, nunca os que já passaram
 * (broadcast não tem um estado consultável tipo `presenceState()` pra repetir de forma
 * confiável — best-effort, mesmo contrato já documentado no topo deste arquivo).
 */
export function watchSessionBroadcast(
  sessionId: string,
  events: WatchSessionBroadcastEvents,
): WatchSessionBroadcastHandle {
  const topic = sessionChannelName(sessionId);
  let entry = sessionBroadcastRegistry.get(topic);

  if (!entry) {
    const channel = supabase.channel(topic, privateChannelOptions());
    const newEntry: SessionBroadcastRegistryEntry = {
      channel,
      listeners: new Set(),
      lastStatus: null,
      lastError: undefined,
    };
    sessionBroadcastRegistry.set(topic, newEntry);
    entry = newEntry;

    channel
      .on('broadcast', { event: 'metrics' }, ({ payload }: { payload: SessionMetrics }) => {
        newEntry.listeners.forEach((listener) => listener.onMetrics(payload));
      })
      .on(
        'broadcast',
        { event: 'state' },
        ({ payload }: { payload: { status: SessionStatus } }) => {
          newEntry.listeners.forEach((listener) => listener.onState(payload.status));
        },
      )
      .subscribe((status: string, error?: Error) => {
        newEntry.lastStatus = status;
        newEntry.lastError = error;
        newEntry.listeners.forEach((listener) => listener.onSubscribed?.(status, error));
      });
  }

  entry.listeners.add(events);
  // Observador tardio: se o canal já respondeu (SUBSCRIBED ou erro), entrega o último status
  // conhecido direto — sem isso, ficaria sem informação nenhuma até o canal mudar de status de
  // novo (o que pode nunca acontecer, ex.: já está SUBSCRIBED e estável).
  if (entry.lastStatus !== null) {
    events.onSubscribed?.(entry.lastStatus, entry.lastError);
  }

  return {
    stop: () => {
      const registryEntry = sessionBroadcastRegistry.get(topic);
      if (!registryEntry) return;
      registryEntry.listeners.delete(events);
      if (registryEntry.listeners.size === 0) {
        sessionBroadcastRegistry.delete(topic);
        void supabase.removeChannel(registryEntry.channel);
      }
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
