-- T012 — Testes de RLS (pgTAP): amigo vê / estranho não vê / insert em sessão encerrada falha.
-- Rodar com: npx supabase test db --local
-- Extensão fora do bloco de transação para persistir entre execuções (idempotente).
create extension if not exists pgtap with schema extensions;

begin;

select plan(6);

-- ---------------------------------------------------------------------------
-- Fixtures: atleta, amigo (aceito) e estranho; uma sessão ativa e uma encerrada do atleta.
-- Como `postgres` é dono das tabelas, estes inserts ignoram RLS (comportamento esperado p/ seed).
-- ---------------------------------------------------------------------------
insert into auth.users (id) values
  ('00000000-0000-0000-0000-000000000001'), -- atleta
  ('00000000-0000-0000-0000-000000000002'), -- amigo
  ('00000000-0000-0000-0000-000000000003'); -- estranho

insert into public.profiles (id, display_name) values
  ('00000000-0000-0000-0000-000000000001', 'Atleta Teste'),
  ('00000000-0000-0000-0000-000000000002', 'Amigo Teste'),
  ('00000000-0000-0000-0000-000000000003', 'Estranho Teste');

insert into public.friendships (user_id, friend_id, status) values
  ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', 'aceito');

insert into public.sessions (id, athlete_id, activity_type, state) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', 'corrida', 'ativa'),
  ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000001', 'corrida', 'encerrada');

-- ---------------------------------------------------------------------------
-- Como o amigo: vê a sessão ativa do atleta.
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated"}';

select isnt_empty(
  $$ select 1 from public.sessions where id = '10000000-0000-0000-0000-000000000001' $$,
  'amigo consegue ver a sessão ativa do atleta'
);

-- amigo envia incentivo para a sessão ATIVA -> permitido.
select lives_ok(
  $$ insert into public.incentives (session_id, sender_id, recipient_id, type)
     values ('10000000-0000-0000-0000-000000000001',
             '00000000-0000-0000-0000-000000000002',
             '00000000-0000-0000-0000-000000000001',
             'bora') $$,
  'amigo consegue enviar incentivo numa sessão ativa'
);

-- amigo tenta enviar incentivo para a sessão ENCERRADA -> bloqueado pela RLS.
select throws_like(
  $$ insert into public.incentives (session_id, sender_id, recipient_id, type)
     values ('10000000-0000-0000-0000-000000000002',
             '00000000-0000-0000-0000-000000000002',
             '00000000-0000-0000-0000-000000000001',
             'bora') $$,
  '%row-level security policy%',
  'insert de incentivo numa sessão encerrada falha'
);

reset role;

-- ---------------------------------------------------------------------------
-- Como o estranho: não vê a sessão do atleta e não consegue enviar incentivo.
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated"}';

select is_empty(
  $$ select 1 from public.sessions where id = '10000000-0000-0000-0000-000000000001' $$,
  'estranho não vê a sessão do atleta'
);

select is_empty(
  $$ select 1 from public.profiles where id = '00000000-0000-0000-0000-000000000001' $$,
  'estranho não vê o perfil do atleta'
);

select throws_like(
  $$ insert into public.incentives (session_id, sender_id, recipient_id, type)
     values ('10000000-0000-0000-0000-000000000001',
             '00000000-0000-0000-0000-000000000003',
             '00000000-0000-0000-0000-000000000001',
             'bora') $$,
  '%row-level security policy%',
  'estranho não consegue enviar incentivo mesmo numa sessão ativa'
);

reset role;

select * from finish();

rollback;
