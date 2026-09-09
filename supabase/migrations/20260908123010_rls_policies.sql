-- T012 — Políticas RLS: só amigos leem/assinam sessions e incentives; incentives só aceita
-- insert em sessão ativa entre amigos (plan §4, constitution §6/§7.5). Depende de T011.

-- ---------------------------------------------------------------------------
-- Helper: amizade ativa entre dois usuários.
-- friendships guarda uma linha por par (user_id = quem pediu); aceitar atualiza a MESMA linha
-- para status='aceito' — então uma linha aceita em qualquer sentido já conta como amizade ativa.
-- security definer + search_path fixo: evita side-channel via search_path e deixa a função
-- decidir a visibilidade (as policies de friendships abaixo continuam sendo a fonte de verdade
-- de quem PODE ver a linha; esta função só responde sim/não).
-- ---------------------------------------------------------------------------
create function public.are_friends(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.friendships f
    where f.status = 'aceito'
      and ((f.user_id = a and f.friend_id = b) or (f.user_id = b and f.friend_id = a))
  );
$$;

comment on function public.are_friends is
  'true se a e b têm amizade aceita (em qualquer sentido). Usada pelas policies de sessions/incentives.';

-- ---------------------------------------------------------------------------
-- profiles — dono lê/edita o próprio; amigos leem (nome/avatar/tema aparecem na UI de amigos).
-- ---------------------------------------------------------------------------
create policy "profiles_select_self_or_friend"
  on public.profiles for select
  to authenticated
  using (id = (select auth.uid()) or public.are_friends((select auth.uid()), id));

create policy "profiles_insert_self"
  on public.profiles for insert
  to authenticated
  with check (id = (select auth.uid()));

create policy "profiles_update_self"
  on public.profiles for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- friendships — cada lado vê as linhas em que participa; só quem pediu cria o pedido; só o
-- destinatário aceita (não dá pra se autoaceitar); qualquer um dos dois remove (cancelar/desfazer).
-- ---------------------------------------------------------------------------
create policy "friendships_select_participant"
  on public.friendships for select
  to authenticated
  using (user_id = (select auth.uid()) or friend_id = (select auth.uid()));

create policy "friendships_insert_requester"
  on public.friendships for insert
  to authenticated
  with check (user_id = (select auth.uid()) and status = 'pendente');

create policy "friendships_update_recipient_accepts"
  on public.friendships for update
  to authenticated
  using (friend_id = (select auth.uid()))
  with check (friend_id = (select auth.uid()) and status = 'aceito');

create policy "friendships_delete_participant"
  on public.friendships for delete
  to authenticated
  using (user_id = (select auth.uid()) or friend_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- sessions — o atleta é dono (cria/atualiza a própria sessão); amigos só leem (assistir ao vivo
-- e ver histórico). Sem policy de delete: sessão encerrada não se apaga (é o registro do Resumo).
-- ---------------------------------------------------------------------------
create policy "sessions_select_owner_or_friend"
  on public.sessions for select
  to authenticated
  using (
    athlete_id = (select auth.uid())
    or public.are_friends((select auth.uid()), athlete_id)
  );

create policy "sessions_insert_owner"
  on public.sessions for insert
  to authenticated
  with check (athlete_id = (select auth.uid()));

create policy "sessions_update_owner"
  on public.sessions for update
  to authenticated
  using (athlete_id = (select auth.uid()))
  with check (athlete_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- incentives — só remetente e destinatário leem (voz/som ficam entre os dois, não é feed
-- público). Insert só quando: remetente autenticado é o sender, sender e recipient são amigos,
-- e a sessão é do recipient e está ATIVA (plan §4 — "sessão não-ativa é rejeitada e descartada").
-- Sem policy de update/delete: incentivo é log imutável (fonte do contador do Resumo).
-- ---------------------------------------------------------------------------
create policy "incentives_select_sender_or_recipient"
  on public.incentives for select
  to authenticated
  using (sender_id = (select auth.uid()) or recipient_id = (select auth.uid()));

create policy "incentives_insert_active_session_between_friends"
  on public.incentives for insert
  to authenticated
  with check (
    sender_id = (select auth.uid())
    and public.are_friends((select auth.uid()), recipient_id)
    and exists (
      select 1
      from public.sessions s
      where s.id = session_id
        and s.athlete_id = recipient_id
        and s.state = 'ativa'
    )
  );
