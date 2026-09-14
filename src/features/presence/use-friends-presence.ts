// T032 — hook React fino sobre `watchFriendsPresence` (T030): observa a presença dos amigos
// informados e expõe o resultado agregado pra tela "Treinando agora" consumir. Não busca a
// lista de amigos sozinho — quem chama (a tela) resolve `friendIds` via `listAcceptedFriendships`
// (T031) e decide como juntar nome + presença; isso mantém o hook com uma única
// responsabilidade e fácil de testar isolado (mock só de `watchFriendsPresence`, sem precisar
// mockar o Supabase de novo — já coberto em `presence-service.test.ts`).
import { useEffect, useState } from 'react';

import { watchFriendsPresence } from '@/features/presence/presence-service';
import type { PresencePayload } from '@/features/presence/presence-service';

export interface UseFriendsPresenceResult {
  /** Só contém amigos ATIVOS agora (friendId → payload) — quem sai do treino some do Map,
   * mesma semântica de `watchFriendsPresence`. */
  readonly presences: ReadonlyMap<string, PresencePayload>;
}

// Referência estável pro caso "sem amigos" — devolvida direto no render (nunca via `setState`
// dentro do efeito): lista vazia nunca tem ninguém ativo, não precisa de uma assinatura pra
// saber disso, e chamar `setState` incondicionalmente no corpo do efeito (em vez de só dentro do
// callback de um evento externo) é o anti-padrão que `react-hooks/set-state-in-effect` proíbe.
const EMPTY_PRESENCES: ReadonlyMap<string, PresencePayload> = new Map();

/**
 * `friendIds` deve ser uma referência estável entre renders (ex.: `useMemo` a partir da lista de
 * amizades aceitas) — do contrário o efeito reassina os canais de presença a cada render.
 */
export function useFriendsPresence(friendIds: readonly string[]): UseFriendsPresenceResult {
  const [presences, setPresences] = useState<ReadonlyMap<string, PresencePayload>>(
    () => EMPTY_PRESENCES,
  );

  useEffect(() => {
    if (friendIds.length === 0) return;

    const handle = watchFriendsPresence(friendIds, setPresences);
    return () => handle.stop();
  }, [friendIds]);

  return { presences: friendIds.length === 0 ? EMPTY_PRESENCES : presences };
}
