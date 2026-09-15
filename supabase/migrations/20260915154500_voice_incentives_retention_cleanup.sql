-- Retenção automática de gravações de voz (constitution §8.4-8.5, inegociável: "gravações de
-- voz... política de retenção... também por causa do 1GB de storage grátis"). Apaga áudios do
-- bucket `voice-incentives` com mais de VOICE_RETENTION_DAYS via pg_cron, diariamente.
--
-- Por que passar pela Storage API (pg_net) em vez de `delete from storage.objects`: testado
-- empiricamente durante esta migração — `storage.objects` tem um trigger de proteção
-- (`storage.protect_delete()`) que BLOQUEIA delete direto justamente pra evitar arquivo físico
-- órfão (o backend de arquivos guarda o conteúdo num path versionado separado da linha de
-- metadado; apagar só a linha não libera o espaço). A API de Storage (`DELETE .../object/
-- {bucket}` com `{"prefixes":[...]}`) apaga as duas coisas de uma vez — validado localmente:
-- metadado e arquivo físico confirmados removidos, um objeto mais novo que a janela confirmado
-- preservado.
--
-- PRÉ-REQUISITO MANUAL, um por ambiente (segredo — nunca num arquivo de migração,
-- constitution §8.3): gravar a `service_role key` e a URL do projeto no Vault, rodando UMA VEZ
-- via SQL Editor do Supabase Dashboard (ou `supabase db shell` local):
--
--   select vault.create_secret('<SUA_SERVICE_ROLE_KEY>', 'service_role_key');
--   select vault.create_secret('<SUA_PROJECT_URL>', 'project_url');
--     -- produção: 'https://<project-ref>.supabase.co'
--     -- local: 'http://kong:8000' (nome do serviço Kong na rede interna do Docker Compose do
--     --         `supabase start`; ambientes locais mais antigos podem variar o nome do container)
--
-- Sem os dois secrets, a função abaixo levanta um `warning` (visível em `cron.job_run_details`)
-- e não faz nada — não trava o app, só a limpeza automática fica pausada até alguém configurar.

create extension if not exists pg_net;
create extension if not exists pg_cron;

create or replace function public.cleanup_expired_voice_incentives()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  retention_days constant int := 7;
  service_role_key text;
  supabase_url text;
  expired_paths text[];
begin
  select decrypted_secret into service_role_key
  from vault.decrypted_secrets where name = 'service_role_key' limit 1;
  select decrypted_secret into supabase_url
  from vault.decrypted_secrets where name = 'project_url' limit 1;

  if service_role_key is null or supabase_url is null then
    raise warning
      'cleanup_expired_voice_incentives: secrets "service_role_key"/"project_url" não '
      'configurados no Vault — pulando limpeza (ver comentário no topo da migração).';
    return;
  end if;

  select array_agg(name) into expired_paths
  from storage.objects
  where bucket_id = 'voice-incentives'
    and created_at < now() - (retention_days || ' days')::interval;

  if expired_paths is null or array_length(expired_paths, 1) = 0 then
    return;
  end if;

  -- Fire-and-forget (pg_net é assíncrono por natureza — a fila roda num worker próprio). Falha
  -- de rede/API aqui não derruba o cron job; o objeto tentado de novo no próximo dia.
  perform net.http_delete(
    url := supabase_url || '/storage/v1/object/voice-incentives',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || service_role_key,
      'apikey', service_role_key,
      'Content-Type', 'application/json'
    ),
    body := jsonb_build_object('prefixes', to_jsonb(expired_paths))
  );
end;
$$;

comment on function public.cleanup_expired_voice_incentives is
  'Apaga (via Storage API, nunca DELETE direto — ver storage.protect_delete()) áudios de voz '
  'com mais de 7 dias no bucket voice-incentives. Constitution §8.4-8.5. Precisa dos secrets '
  '"service_role_key"/"project_url" no Vault (ver comentário no topo desta migração).';

select cron.schedule(
  'cleanup-expired-voice-incentives',
  '0 3 * * *', -- diariamente às 3h (horário do servidor Postgres, UTC por padrão no Supabase hospedado)
  $$select public.cleanup_expired_voice_incentives()$$
);
