// T041 — gravação de incentivo de Voz (spec C14: ≤10s, permissão de microfone negada não trava
// as outras formas de incentivo — por isso `permission-denied` é um estado PRÓPRIO deste hook,
// isolado: quem usa (`amigo/[id].tsx`) só desabilita o controle de Voz nesse caso, #Bora!/Sons
// continuam de pé).
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';

export const MAX_VOICE_RECORDING_SECONDS = 10;

export type VoiceRecorderStatus = 'idle' | 'recording' | 'stopped' | 'permission-denied' | 'error';

export interface UseVoiceRecorderResult {
  readonly status: VoiceRecorderStatus;
  readonly elapsedSeconds: number;
  /** `file://` local do último áudio gravado — `null` até parar de gravar com sucesso. */
  readonly uri: string | null;
  readonly errorMessage: string | null;
  readonly start: () => Promise<void>;
  /** Para manualmente (toque em "Parar") — o auto-stop em `MAX_VOICE_RECORDING_SECONDS`
   * chama o mesmo caminho internamente. */
  readonly stop: () => Promise<void>;
}

export function useVoiceRecorder(): UseVoiceRecorderResult {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(recorder, 250);
  const [status, setStatus] = useState<VoiceRecorderStatus>('idle');
  const [uri, setUri] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const autoStopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearAutoStopTimer = useCallback(() => {
    if (autoStopTimerRef.current !== null) {
      clearTimeout(autoStopTimerRef.current);
      autoStopTimerRef.current = null;
    }
  }, []);

  const stop = useCallback(async () => {
    clearAutoStopTimer();
    if (!recorder.isRecording) return;
    await recorder.stop();
    setUri(recorder.uri);
    setStatus('stopped');
  }, [recorder, clearAutoStopTimer]);

  const start = useCallback(async () => {
    setErrorMessage(null);
    setUri(null);

    const { granted } = await requestRecordingPermissionsAsync();
    if (!granted) {
      setStatus('permission-denied');
      return;
    }

    try {
      await recorder.prepareToRecordAsync();
      recorder.record();
      setStatus('recording');
      autoStopTimerRef.current = setTimeout(() => {
        void stop();
      }, MAX_VOICE_RECORDING_SECONDS * 1000);
    } catch (erro) {
      setStatus('error');
      setErrorMessage(erro instanceof Error ? erro.message : String(erro));
    }
  }, [recorder, stop]);

  useEffect(() => clearAutoStopTimer, [clearAutoStopTimer]);

  return {
    status,
    elapsedSeconds: Math.floor((recorderState.durationMillis ?? 0) / 1000),
    uri,
    errorMessage,
    start,
    stop,
  };
}
