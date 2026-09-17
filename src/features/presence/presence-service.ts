// T030 — serviço de presença "treinando agora" (plan §3.1). Canal Realtime POR AMIZADE
// (`presence:user:{id}`), não um `presence:friends` único: evita precisar de Realtime
// Authorization (RLS em `realtime.messages`) pra não vazar presença a quem não é amigo — quem
// pode assistir já é filtrado no cliente pela lista de amizades aceitas (RLS de `friendships`).
// Módulo puro (sem React) — `use-live-session.ts` chama `startPresenceBroadcast` diretamente;
// a tela "Treinando agora" (T032) usa `watchFriendsPresence` por trás de um hook próprio.
import { supabase } from '@/lib/supabase';

export interface PresencePayload {
  readonly activityType: string;
  readonly sessionId: string;
}

export function presenceChannelName(userId: string): string {
  return `presence:user:${userId}`;
}

export interface PresenceBroadcastHandle {
  readonly stop: () => Promise<void>;
}

/**
 * Assina o canal de presença do usuário autenticado e faz `track()` do payload — visível pra
 * quem estiver observando esse mesmo canal (`watchFriendPresence`). Resolve o usuário
 * internamente (mesmo padrão de `session-service.ts#persistSession`), não recebe `userId`.
 *
 * T044 — reconexão: a lib reassina o canal sozinha depois de uma queda de rede, mas o servidor
 * não lembra o `track()` anterior — por isso refazemos `track()` em TODO `SUBSCRIBED`, não só no
 * primeiro. A promise retornada por esta função, no entanto, só resolve/rejeita na PRIMEIRA
 * resolução (`resolved`): depois dela, `CHANNEL_ERROR`/`TIMED_OUT` não devem mais rejeitar nada
 * (ninguém mais está esperando essa promise, e a lib já tenta reconectar sozinha) — só best-effort.
 */
export async function startPresenceBroadcast(
  payload: PresencePayload,
): Promise<PresenceBroadcastHandle> {
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError) throw userError;
  if (!userData.user) {
    throw new Error('Sem usuário autenticado — não é possível transmitir presença.');
  }

  const channel = supabase.channel(presenceChannelName(userData.user.id), {
    config: { presence: { key: userData.user.id } },
  });

  let resolved = false;

  await new Promise<void>((resolve, reject) => {
    channel.subscribe((status: string) => {
      if (status === 'SUBSCRIBED') {
        channel
          .track(payload)
          .then(() => {
            resolved = true;
            resolve();
          })
          .catch((erro: unknown) => {
            // Depois da primeira resolução, uma falha ao re-`track()` numa reconexão é
            // best-effort: não há mais ninguém esperando a promise inicial.
            if (!resolved) reject(erro);
          });
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        if (!resolved) {
          reject(new Error(`Não foi possível assinar o canal de presença (${status}).`));
        }
      }
    });
  });

  return {
    stop: async () => {
      await channel.untrack();
      await supabase.removeChannel(channel);
    },
  };
}

export interface FriendPresenceHandle {
  readonly stop: () => void;
}

interface FriendPresenceRegistryEntry {
  readonly channel: ReturnType<typeof supabase.channel>;
  readonly listeners: Set<(payload: PresencePayload | null) => void>;
}

/**
 * Registro compartilhado por tópico (module-level) — corrige um crash de campo (T043): dois
 * observadores independentes do MESMO amigo (ex.: a lista "Treinando agora" da Início e a tela
 * `amigo/[id]`, que ficam montadas ao mesmo tempo — `(tabs)` não desmonta quando `amigo/[id]` é
 * empilhada por cima, ver `_layout.tsx`) chamavam `watchFriendPresence` pro MESMO
 * `presence:user:{friendId}`. `supabase.channel(topic)` deduplica por tópico e devolve o MESMO
 * objeto de canal pro segundo call-site — que então tentava `.on('presence', ...)` num canal já
 * `joined`, e a lib lança "cannot add `presence` callbacks for ... after `subscribe()`". Com o
 * registro, múltiplos observadores do mesmo tópico dividem UMA única assinatura real.
 */
const friendPresenceRegistry = new Map<string, FriendPresenceRegistryEntry>();

/**
 * Só para testes — limpa o registro sem chamar `removeChannel` nos canais que sobraram.
 * Necessário porque o registro é estado de módulo e o Jest não reseta módulos entre `it`s
 * neste projeto; sem isto, um teste que não chama `stop()` vaza sua entrada pro próximo teste
 * que reusar o mesmo `friendId`/tópico. Nunca chamado em código de produção.
 */
export function __resetFriendPresenceRegistryForTests(): void {
  friendPresenceRegistry.clear();
}

function currentFriendPayload(
  channel: ReturnType<typeof supabase.channel>,
): PresencePayload | null {
  const state = channel.presenceState<PresencePayload>();
  const [primeiraEntrada] = Object.values(state).flat();
  return primeiraEntrada ?? null;
}

/** Observa se UM amigo está transmitindo presença — `onChange(null)` quando ele não está (saiu
 * ou nunca entrou). Quem observa nunca faz `track()`, só lê (`stop()` não precisa de `untrack`).
 * Múltiplos observadores do mesmo `friendId` dividem uma única assinatura real (ver
 * `friendPresenceRegistry` acima) — cada um só é removido quando o último `stop()` dele mesmo. */
export function watchFriendPresence(
  friendId: string,
  onChange: (payload: PresencePayload | null) => void,
): FriendPresenceHandle {
  const topic = presenceChannelName(friendId);
  let entry = friendPresenceRegistry.get(topic);

  if (!entry) {
    const channel = supabase.channel(topic, { config: { presence: { enabled: true } } });
    const newEntry: FriendPresenceRegistryEntry = { channel, listeners: new Set() };
    friendPresenceRegistry.set(topic, newEntry);
    entry = newEntry;

    channel
      .on('presence', { event: 'sync' }, () => {
        const payload = currentFriendPayload(channel);
        newEntry.listeners.forEach((listener) => listener(payload));
      })
      .subscribe();
  }

  entry.listeners.add(onChange);

  // Observador tardio: se já sabemos o estado atual (um `sync` já rolou pra outro observador
  // deste mesmo tópico), entrega direto — sem isso, ficaria preso até o próximo `sync` do
  // servidor, que pode nunca chegar se o amigo não mudar de estado.
  const alreadyKnownPayload = currentFriendPayload(entry.channel);
  if (alreadyKnownPayload !== null) {
    onChange(alreadyKnownPayload);
  }

  return {
    stop: () => {
      const registryEntry = friendPresenceRegistry.get(topic);
      if (!registryEntry) return;
      registryEntry.listeners.delete(onChange);
      if (registryEntry.listeners.size === 0) {
        friendPresenceRegistry.delete(topic);
        void supabase.removeChannel(registryEntry.channel);
      }
    },
  };
}

export interface FriendsPresenceHandle {
  readonly stop: () => void;
}

/** Observa vários amigos de uma vez, agregando num `Map` (friendId → payload) — só contém
 * quem está ativo agora; quem sai do treino é removido do Map, não fica com valor `null`. */
export function watchFriendsPresence(
  friendIds: readonly string[],
  onChange: (presences: ReadonlyMap<string, PresencePayload>) => void,
): FriendsPresenceHandle {
  const presences = new Map<string, PresencePayload>();

  const handles = friendIds.map((friendId) =>
    watchFriendPresence(friendId, (payload) => {
      if (payload) {
        presences.set(friendId, payload);
      } else {
        presences.delete(friendId);
      }
      onChange(new Map(presences));
    }),
  );

  return {
    stop: () => {
      handles.forEach((handle) => handle.stop());
    },
  };
}
