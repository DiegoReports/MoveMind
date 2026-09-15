// T039/T040/T041 — reprodução de incentivos recebidos (plan §6: háptica a cada incentivo +
// fila). Reage a `incentiveQueue.current` (T038, `use-live-session.ts`) e decide COMO tocar
// cada tipo — TTS para #Bora!, asset local para Som, download+signed URL para Voz — mantendo
// `features/session/` livre de `expo-speech`/`expo-audio` (plan §7: "features/incentives/
// guarda... tts, sons, voz, háptica, fila").
//
// `setAudioModeAsync({ playsInSilentMode: true })` (plan §6) é configurado uma vez ao montar:
// pré-requisito pro `expo-speech`/`expo-audio` tocarem com o iPhone no modo silencioso —
// validação real em iPhone fica pra T043/T046 (constitution: validação começa por Android).
import { useEffect, useRef } from 'react';
import * as Haptics from 'expo-haptics';
import { setAudioModeAsync } from 'expo-audio';

import type { ReceivedIncentive } from '@/features/incentives/incentive-queue';
import { resolveOwnNomeDeTorcida } from '@/features/incentives/own-nome-de-torcida';
import { playSound } from '@/features/incentives/sound-player';
import { announceBora } from '@/features/incentives/tts';
import { playVoiceIncentive } from '@/features/incentives/voice-player';

async function playIncentive(incentive: ReceivedIncentive, nomeDeTorcida: string): Promise<void> {
  switch (incentive.type) {
    case 'bora':
      await announceBora(nomeDeTorcida);
      return;
    case 'som':
      if (incentive.soundId) await playSound(incentive.soundId);
      return;
    case 'voz':
      if (incentive.url) await playVoiceIncentive(incentive.url);
      return;
  }
}

/**
 * Monta-se do lado de quem RECEBE (`sessao/[id].tsx`, T042) — reage a cada mudança de `current`
 * disparando háptica + a reprodução do tipo certo, e chama `onFinished` (que por sua vez chama
 * `notifyIncentivePlaybackFinished()` do `useLiveSession`) para liberar o próximo da fila.
 */
export function useIncentivePlayback(
  current: ReceivedIncentive | null,
  onFinished: () => void,
): void {
  const nomeRef = useRef<string | null>(null);

  useEffect(() => {
    resolveOwnNomeDeTorcida().then((nome) => {
      nomeRef.current = nome;
    });
    setAudioModeAsync({ playsInSilentMode: true }).catch(() => {
      // Best-effort — sem isso, o pior caso é o áudio não tocar no modo silencioso do iOS
      // (fallback de háptica ainda funciona, ver plan §6 "DECISÃO EM ABERTO").
    });
  }, []);

  useEffect(() => {
    if (!current) return;

    let cancelado = false;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    playIncentive(current, nomeRef.current ?? 'Atleta').then(() => {
      if (!cancelado) onFinished();
    });

    return () => {
      cancelado = true;
    };
  }, [current, onFinished]);
}
