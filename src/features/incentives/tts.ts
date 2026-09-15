// T039 — síntese de voz local do #Bora! (plan §3.2/§6): "Bora [nome de torcida]!" via voz PT-BR
// do sistema, síntese no próprio dispositivo de quem recebe (constitution §8.6 — nome nunca sai
// do aparelho). `onError` resolve em vez de rejeitar — uma falha de TTS (ex.: voz PT-BR
// indisponível no aparelho) não pode travar a fila de reprodução de incentivos (T038).
import * as Speech from 'expo-speech';

export function announceBora(nomeDeTorcida: string): Promise<void> {
  return new Promise((resolve) => {
    Speech.speak(`Bora ${nomeDeTorcida}!`, {
      language: 'pt-BR',
      onDone: () => resolve(),
      onStopped: () => resolve(),
      onError: () => resolve(),
    });
  });
}
