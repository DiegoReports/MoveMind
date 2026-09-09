-- T013 — Auth por e-mail mínima: ao criar um usuário em auth.users (signup), cria automaticamente
-- a linha correspondente em public.profiles. Sem isso, um usuário recém-logado não tem perfil e
-- cai fora das policies de T012 (que dependem de public.profiles existir para o id do usuário).
--
-- display_name inicial = o que vier em raw_user_meta_data.display_name (se o app mandar no
-- signup), senão o prefixo do e-mail antes do @. É só um valor de partida — o usuário edita
-- depois (fora do escopo desta feature).

create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1))
  );
  return new;
end;
$$;

comment on function public.handle_new_user is
  'Cria a linha de profiles no momento do signup (T013). security definer: roda com privilégio '
  'de dono da função porque a policy de insert de profiles exige auth.uid() = id, e este trigger '
  'dispara fora de uma sessão autenticada normal.';

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
