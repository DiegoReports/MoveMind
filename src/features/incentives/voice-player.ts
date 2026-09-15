// T041 — reprodução do incentivo de Voz recebido. `incentive.url` é o PATH no bucket (ver
// `voice-upload-service.ts`), não uma signed URL — gera uma de vida curta (~60s, só o tempo de
// baixar/tocar) na hora de tocar. Mesma API imperativa de `sound-player.ts` (`createAudioPlayer`).
import { createAudioPlayer } from 'expo-audio';

import { supabase } from '@/lib/supabase';

const SIGNED_URL_TTL_SECONDS = 60;

/** Sem áudio disponível (path expirado/removido, erro de rede) é no-op silencioso — mesmo
 * espírito de `sound-player.ts#playSound` com um id desconhecido: não trava a fila (T038). */
export async function playVoiceIncentive(path: string): Promise<void> {
  const { data, error } = await supabase.storage
    .from('voice-incentives')
    .createSignedUrl(path, SIGNED_URL_TTL_SECONDS);
  if (error || !data) return;

  await new Promise<void>((resolve) => {
    const player = createAudioPlayer(data.signedUrl);
    const subscription = player.addListener('playbackStatusUpdate', (status) => {
      if (status.didJustFinish) {
        subscription.remove();
        player.remove();
        resolve();
      }
    });
    player.play();
  });
}
