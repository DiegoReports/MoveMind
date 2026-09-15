// T041 — upload do áudio de Voz gravado (spec C14) para o bucket privado `voice-incentives`
// (já existe desde T011). `File#arrayBuffer()` (expo-file-system, API nova do SDK 57) lê o
// `file://` local direto como `ArrayBuffer` — mais confiável em React Native do que
// `fetch(uri).then(r => r.blob())`, que tem histórico de truncar/corromper uploads binários no
// Supabase Storage.
//
// Path: `{sessionId}/{senderId}/{timestampMs}.m4a` — bate com `(storage.foldername(name))[1]`/
// `[2]` das policies em `supabase/migrations/*_voice_incentives_storage_policies.sql`.
import { File } from 'expo-file-system';

import { supabase } from '@/lib/supabase';

export interface UploadVoiceIncentiveInput {
  readonly sessionId: string;
  readonly localUri: string;
}

/** Retorna o PATH do objeto no bucket — não uma signed URL (bucket privado, signed URL
 * expiraria antes do Resumo ler `incentives.payload` depois). Quem toca (`voice-player.ts`)
 * gera a signed URL na hora. */
export async function uploadVoiceIncentive({
  sessionId,
  localUri,
}: UploadVoiceIncentiveInput): Promise<string> {
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError) throw userError;
  if (!userData.user) {
    throw new Error('Sem usuário autenticado — não é possível enviar áudio (T013).');
  }

  const path = `${sessionId}/${userData.user.id}/${Date.now()}.m4a`;
  const arrayBuffer = await new File(localUri).arrayBuffer();

  const { error } = await supabase.storage
    .from('voice-incentives')
    .upload(path, arrayBuffer, { contentType: 'audio/m4a' });
  if (error) throw error;

  return path;
}
