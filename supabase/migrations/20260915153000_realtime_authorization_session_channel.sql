-- Correção de segurança pós-revisão T036-T042: o canal `session:{sessionId}` (Broadcast,
-- T033/T038) não tinha Realtime Authorization — qualquer usuário autenticado que soubesse um
-- `sessionId` podia, pelo SDK, forjar um `channel.send({event:'incentive', payload:{...}})`
-- direto no canal, sem passar pela RLS de `incentives` (sender=self + amigo + sessão ativa,
-- ver `incentives_insert_active_session_between_friends`). O app do atleta tocaria áudio/
-- vibraria como se fosse um amigo de verdade, inclusive exibindo o nome de um amigo real
-- (spoofing) — porque o handler de recepção confiava cegamente em qualquer coisa que chegasse
-- no canal.
--
-- Correção em duas partes:
-- 1. O evento `incentive` passa a ser disparado por TRIGGER no insert de `incentives` (padrão
--    "Broadcast from Database" do Supabase Realtime), nunca mais pelo cliente — só existe se a
--    linha em `incentives` existir de verdade, o que já exige ter passado pela RLS de verdade.
-- 2. `realtime.messages` (a tabela por trás de canais Broadcast) ganha RLS restringindo quem
--    pode ENVIAR (só o próprio atleta, só `metrics`/`state` — nunca `incentive`, que só o
--    trigger consegue inserir, via SECURITY DEFINER) e quem pode RECEBER (o atleta ou amigos
--    dele) no tópico `session:{sessionId}`. Isso exige que o cliente assine o canal com
--    `config: { private: true }` (`session-broadcast-service.ts`) — canais não-privados não
--    passam pela checagem de RLS.

-- ---------------------------------------------------------------------------
-- 1. Broadcast from Database: trigger em `incentives` substitui o broadcast feito pelo cliente
--    em `incentive-service.ts`.
-- ---------------------------------------------------------------------------
create function public.broadcast_incentive()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform realtime.broadcast_changes(
    'session:' || new.session_id::text,  -- topic
    'incentive',                          -- event
    'INSERT',                             -- operation
    'incentives',                         -- table
    'public',                             -- schema
    new,                                  -- new record
    null                                  -- old record (não existe em insert)
  );
  return new;
end;
$$;

comment on function public.broadcast_incentive is
  'Dispara o evento `incentive` no canal `session:{sessionId}` ao inserir em `incentives` — '
  '"Broadcast from Database": só existe se a linha existir de verdade (já passou pela RLS de '
  'incentives), diferente do broadcast antigo feito pelo cliente logo após o insert. '
  'security definer: roda como o dono da função (bypassa a RLS nova de realtime.messages abaixo '
  '— só ESTE trigger consegue inserir um evento `incentive`, nenhum cliente consegue).';

create trigger incentives_broadcast_on_insert
  after insert on public.incentives
  for each row execute function public.broadcast_incentive();

-- ---------------------------------------------------------------------------
-- 2. Realtime Authorization: RLS em `realtime.messages` pro tópico `session:{sessionId}`.
-- ---------------------------------------------------------------------------

-- Envio: só o próprio atleta, só `metrics`/`state` (T033) — nunca `incentive` (só o trigger
-- acima consegue, via security definer, que bypassa esta policy).
create policy "session_broadcast_send_metrics_state"
  on realtime.messages for insert
  to authenticated
  with check (
    realtime.topic() like 'session:%'
    and realtime.messages.event in ('metrics', 'state')
    and exists (
      select 1
      from public.sessions s
      where s.id::text = split_part(realtime.topic(), ':', 2)
        and s.athlete_id = (select auth.uid())
    )
  );

-- Recepção: o próprio atleta (recebe seus próprios `incentive`) ou amigos dele (assistem
-- `metrics`/`state`, T034) — mesma regra de visibilidade de `sessions_select_owner_or_friend`.
create policy "session_broadcast_receive"
  on realtime.messages for select
  to authenticated
  using (
    realtime.topic() like 'session:%'
    and exists (
      select 1
      from public.sessions s
      where s.id::text = split_part(realtime.topic(), ':', 2)
        and (
          s.athlete_id = (select auth.uid())
          or public.are_friends((select auth.uid()), s.athlete_id)
        )
    )
  );
