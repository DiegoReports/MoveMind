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

/** Observa se UM amigo está transmitindo presença — `onChange(null)` quando ele não está (saiu
 * ou nunca entrou). Quem observa nunca faz `track()`, só lê (`stop()` não precisa de `untrack`). */
export function watchFriendPresence(
  friendId: string,
  onChange: (payload: PresencePayload | null) => void,
): FriendPresenceHandle {
  const channel = supabase.channel(presenceChannelName(friendId), {
    config: { presence: { enabled: true } },
  });

  function handleSync() {
    const state = channel.presenceState<PresencePayload>();
    const [primeiraEntrada] = Object.values(state).flat();
    onChange(primeiraEntrada ?? null);
  }

  channel.on('presence', { event: 'sync' }, handleSync).subscribe();

  return {
    stop: () => {
      void supabase.removeChannel(channel);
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
