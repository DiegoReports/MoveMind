// T031 — Amigos mínima: serviço de dados de amizade (`friendships` + `profiles`), mesmo padrão
// de `session-service.ts` (`{ data, error } → if (error) throw`). Sem RPC/join SQL customizado:
// cada função de listagem faz 1 query em `friendships` e, quando precisa de nome, uma 2ª query
// em `profiles` pelos ids encontrados.
//
// Descoberta de RLS que molda o tipo de retorno abaixo: `profiles_select_self_or_friend`
// (20260908123010_rls_policies.sql) só libera leitura do perfil de quem já é amigo ACEITO
// (`are_friends()` filtra por `status='aceito'`). Para pedidos pendentes (T031 usa ID colado
// manualmente, spec ainda sem busca por e-mail) o outro lado costuma ainda não ser amigo aceito
// — o Supabase não erra, só devolve 0 linhas de `profiles` pra esse id. Por isso `displayName`
// é `string | null`: `null` significa "perfil ainda não legível", e quem exibe decide o
// fallback (ex.: mostrar o próprio ID).
import { supabase } from '@/lib/supabase';

export interface FriendshipParticipant {
  readonly friendshipId: string;
  /** id do OUTRO usuário na amizade/pedido — nunca o usuário logado. */
  readonly userId: string;
  /** `null` quando a RLS de `profiles` ainda não libera esse perfil (ver nota acima). */
  readonly displayName: string | null;
}

interface FriendshipRow {
  id: string;
  user_id: string;
  friend_id: string;
}

interface ProfileNameRow {
  id: string;
  display_name: string;
}

interface ParticipantRow {
  friendshipId: string;
  otherUserId: string;
}

/** Exportada para T042 (`sessao/[id].tsx`) resolver o nome de quem mandou um incentivo —
 * reaproveita a mesma query/RLS em vez de duplicá-la. */
export async function fetchDisplayNames(userIds: readonly string[]): Promise<Map<string, string>> {
  if (userIds.length === 0) return new Map();

  const { data, error } = await supabase
    .from('profiles')
    .select('id, display_name')
    .in('id', userIds);
  if (error) throw error;

  const rows = (data ?? []) as ProfileNameRow[];
  return new Map(rows.map((row) => [row.id, row.display_name]));
}

async function toParticipants(rows: readonly ParticipantRow[]): Promise<FriendshipParticipant[]> {
  const names = await fetchDisplayNames(rows.map((row) => row.otherUserId));
  return rows.map((row) => ({
    friendshipId: row.friendshipId,
    userId: row.otherUserId,
    displayName: names.get(row.otherUserId) ?? null,
  }));
}

/** Amizades com `status='aceito'` em que o usuário participa, de qualquer lado (`user_id` ou
 * `friend_id` — aceitar atualiza a mesma linha, não cria uma nova). */
export async function listAcceptedFriendships(userId: string): Promise<FriendshipParticipant[]> {
  const { data, error } = await supabase
    .from('friendships')
    .select('id, user_id, friend_id')
    .eq('status', 'aceito')
    .or(`user_id.eq.${userId},friend_id.eq.${userId}`);
  if (error) throw error;

  const rows = (data ?? []) as FriendshipRow[];
  return toParticipants(
    rows.map((row) => ({
      friendshipId: row.id,
      otherUserId: row.user_id === userId ? row.friend_id : row.user_id,
    })),
  );
}

/** Pedidos de amizade pendentes RECEBIDOS pelo usuário (ele é `friend_id` — quem pode aceitar). */
export async function listPendingIncoming(userId: string): Promise<FriendshipParticipant[]> {
  const { data, error } = await supabase
    .from('friendships')
    .select('id, user_id')
    .eq('status', 'pendente')
    .eq('friend_id', userId);
  if (error) throw error;

  const rows = (data ?? []) as Pick<FriendshipRow, 'id' | 'user_id'>[];
  return toParticipants(rows.map((row) => ({ friendshipId: row.id, otherUserId: row.user_id })));
}

/** Pedidos de amizade pendentes ENVIADOS pelo usuário (ele é `user_id`) — só para dar feedback
 * visual de "aguardando aceite". */
export async function listPendingOutgoing(userId: string): Promise<FriendshipParticipant[]> {
  const { data, error } = await supabase
    .from('friendships')
    .select('id, friend_id')
    .eq('status', 'pendente')
    .eq('user_id', userId);
  if (error) throw error;

  const rows = (data ?? []) as Pick<FriendshipRow, 'id' | 'friend_id'>[];
  return toParticipants(rows.map((row) => ({ friendshipId: row.id, otherUserId: row.friend_id })));
}

/** Envia um pedido de amizade (`status='pendente'`) — RLS (`friendships_insert_requester`) só
 * permite inserir como o próprio `user_id`; `friend_id` errado/duplicado/auto-amizade vira erro
 * do Postgres (check constraints), propagado como está. */
export async function requestFriendship(userId: string, friendId: string): Promise<void> {
  const { error } = await supabase
    .from('friendships')
    .insert({ user_id: userId, friend_id: friendId, status: 'pendente' });
  if (error) throw error;
}

/** Nome do amigo pelo id (T034, `amigo/[id].tsx`) — mesma RLS/fallback de `displayName` acima:
 * `null` quando o perfil ainda não é legível (não deveria acontecer aqui, já que só se chega
 * nesta tela por um amigo ACEITO, mas o chamador trata como "sem nome" por segurança mesmo assim). */
export async function getFriendDisplayName(friendId: string): Promise<string | null> {
  const names = await fetchDisplayNames([friendId]);
  return names.get(friendId) ?? null;
}

/** Aceita um pedido recebido — RLS (`friendships_update_recipient_accepts`) só permite ao
 * `friend_id` da linha, e só transiciona para `status='aceito'`. */
export async function acceptFriendship(friendshipId: string): Promise<void> {
  const { error } = await supabase
    .from('friendships')
    .update({ status: 'aceito' })
    .eq('id', friendshipId);
  if (error) throw error;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Validação de formato antes de gastar uma ida ao Supabase com um ID colado errado — não
 * substitui a validação do banco (RLS + constraints), só dá feedback mais rápido na UI. */
export function isValidUuid(value: string): boolean {
  return UUID_REGEX.test(value.trim());
}
