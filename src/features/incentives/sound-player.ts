// T040 — reprodução de Sons empacotados (plan §3.2: "assets empacotados no app... sem upload;
// funciona offline"). API imperativa de `expo-audio` (`createAudioPlayer`, não o hook
// `useAudioPlayer`) porque isto roda dentro de um `useEffect` de `use-incentive-playback.ts`,
// fora de render de componente.
import { createAudioPlayer } from 'expo-audio';

import { findSoundCatalogEntry } from './sound-catalog';

/** Toca o som pelo id do catálogo; resolve quando termina. Catálogo desatualizado (id
 * desconhecido — ex.: veio de um remetente numa versão mais nova do app) é no-op silencioso,
 * não trava a fila de reprodução de incentivos (T038). */
export function playSound(soundId: string): Promise<void> {
  const entry = findSoundCatalogEntry(soundId);
  if (!entry) return Promise.resolve();

  return new Promise((resolve) => {
    const player = createAudioPlayer(entry.asset);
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
