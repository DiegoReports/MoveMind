-- T041 — Políticas de Storage para o bucket `voice-incentives` (criado em T011, sem policies
-- até aqui). Path do objeto: `{sessionId}/{senderId}/{timestampMs}.m4a` (ver
-- `voice-upload-service.ts`) — `storage.foldername(name)` dá os segmentos do path, então
-- `[1]` = sessionId, `[2]` = senderId.
--
-- CORREÇÃO (revisão de segurança pós-T041): a versão original deste arquivo assumia "o objeto
-- só existe depois que o insert em `incentives` (que já checou amizade + sessão ativa) teve
-- sucesso" — mas a ordem real do fluxo (`amigo/[id].tsx` → `uploadVoiceIncentive` → só DEPOIS
-- `sendIncentive`) é o INVERSO: o upload acontece ANTES do insert em `incentives`. Isso deixava
-- a policy de insert aceitar áudio de QUALQUER usuário autenticado em QUALQUER pasta de sessão
-- de terceiros (só checava `sender_id = auth.uid()`, sem checar amizade/sessão ativa) — vetor de
-- abuso de quota do free tier (constitution §2) e de "plantar" áudio que o dono da sessão
-- poderia depois reproduzir. A policy abaixo replica a MESMA checagem de
-- `incentives_insert_active_session_between_friends` (20260908123010_rls_policies.sql):
-- insert só quando existe uma sessão ATIVA cujo `athlete_id` é amigo do remetente.
--
-- Select: remetente (dono do arquivo) OU o dono da sessão (destinatário do incentivo) leem.
-- Sem policy de update/delete — imutável, mesmo espírito de `incentives` (log, não editável).

create policy "voice_incentives_insert_sender"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'voice-incentives'
    and (storage.foldername(name))[2] = (select auth.uid())::text
    and exists (
      select 1
      from public.sessions s
      where s.id::text = (storage.foldername(name))[1]
        and s.state = 'ativa'
        and public.are_friends((select auth.uid()), s.athlete_id)
    )
  );

create policy "voice_incentives_select_sender_or_recipient"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'voice-incentives'
    and (
      (storage.foldername(name))[2] = (select auth.uid())::text
      or exists (
        select 1
        from public.sessions s
        where s.id::text = (storage.foldername(name))[1]
          and s.athlete_id = (select auth.uid())
      )
    )
  );

-- Mitigação de custo/abuso independente da RLS acima (defesa em profundidade): ~10s de m4a no
-- preset HIGH_QUALITY (128kbps, ver `voice-recorder.ts`) pesa ~160KB — 1MB dá folga generosa
-- pro container/metadata sem abrir espaço para upload de arquivos grandes.
update storage.buckets
set file_size_limit = 1048576,
    allowed_mime_types = array['audio/m4a', 'audio/mp4', 'audio/x-m4a']
where id = 'voice-incentives';
