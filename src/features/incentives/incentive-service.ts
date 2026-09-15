// T037 — envio de incentivos (plan §3.2/§3.3). Módulo isolado, sem React — mesmo padrão de
// `session-service.ts` (`{data,error}→throw`).
//
// CORREÇÃO (revisão de segurança pós-T042): esta função costumava, além do insert, fazer
// `channel.send({event:'incentive', ...})` diretamente do cliente. Isso abria uma brecha: o
// canal `session:{sessionId}` não tinha Realtime Authorization, então QUALQUER usuário
// autenticado que soubesse o `sessionId` podia forjar esse mesmo evento direto pelo SDK, sem
// nunca passar pelo insert/RLS — o app do atleta tocaria áudio/vibraria como se fosse um amigo
// de verdade (spoofing).
//
// O broadcast agora é feito por um TRIGGER no banco (`public.broadcast_incentive`, migração
// `20260915153000_realtime_authorization_session_channel.sql`) — "Broadcast from Database": só
// existe se a linha em `incentives` existir de verdade (já passou pela RLS
// `incentives_insert_active_session_between_friends`). `realtime.messages` ganhou RLS própria
// que bloqueia qualquer cliente de inserir um evento `incentive` manualmente — só o trigger
// (security definer) consegue. Esta função, portanto, só precisa inserir a linha; nada mais.
import { supabase } from '@/lib/supabase';
import type { SendIncentiveInput } from './incentive-types';

function buildPayload(input: SendIncentiveInput): { soundId: string } | { url: string } | null {
  switch (input.type) {
    case 'bora':
      return null;
    case 'som':
      return { soundId: input.soundId };
    case 'voz':
      return { url: input.url };
  }
}

export async function sendIncentive(input: SendIncentiveInput): Promise<void> {
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError) throw userError;
  if (!userData.user) {
    throw new Error('Sem usuário autenticado — não é possível enviar incentivo (T013).');
  }

  const { error } = await supabase.from('incentives').insert({
    session_id: input.sessionId,
    sender_id: userData.user.id,
    recipient_id: input.recipientId,
    type: input.type,
    payload: buildPayload(input),
  });
  if (error) throw error;
}
