// T024 — persistência dos limiares configuráveis (auto-trava, pausa longa, tempo de hold).
// Mesmo padrão de `src/theme/storage.ts` (T007): AsyncStorage, best-effort (falha silenciosa),
// valida o formato antes de aceitar um valor lido.
import AsyncStorage from '@react-native-async-storage/async-storage';

import { DEFAULT_HOLD_DURATION_MS } from '@/components/use-hold-gesture';
import { DEFAULT_AUTO_TRAVA_TIMEOUT_MS, DEFAULT_PAUSA_LONGA_LEMBRETE_MS } from './use-live-session';

/** Os 3 limiares que a T024 expõe em Configurações — não inclui `autoPausaTimeoutMs`
 * (T023): a tarefa só pede auto-trava, pausa longa e tempo de hold. */
export interface SessionSettings {
  readonly autoTravaTimeoutMs: number;
  readonly pausaLongaLembreteMs: number;
  readonly holdDurationMs: number;
}

export const DEFAULT_SESSION_SETTINGS: SessionSettings = {
  autoTravaTimeoutMs: DEFAULT_AUTO_TRAVA_TIMEOUT_MS,
  pausaLongaLembreteMs: DEFAULT_PAUSA_LONGA_LEMBRETE_MS,
  holdDurationMs: DEFAULT_HOLD_DURATION_MS,
};

const STORAGE_KEY = '@movemind/session-settings';

function isSessionSettings(value: unknown): value is SessionSettings {
  if (typeof value !== 'object' || value === null) return false;
  const { autoTravaTimeoutMs, pausaLongaLembreteMs, holdDurationMs } = value as Record<
    string,
    unknown
  >;
  return (
    typeof autoTravaTimeoutMs === 'number' &&
    typeof pausaLongaLembreteMs === 'number' &&
    typeof holdDurationMs === 'number'
  );
}

/** Lê os limiares persistidos. `null` se nunca configurados ou valor inválido/corrompido. */
export async function getPersistedSessionSettings(): Promise<SessionSettings | null> {
  try {
    const stored = await AsyncStorage.getItem(STORAGE_KEY);
    if (stored === null) return null;
    const parsed: unknown = JSON.parse(stored);
    return isSessionSettings(parsed) ? parsed : null;
  } catch {
    // Storage indisponível ou JSON corrompido — segue sem preferência persistida.
    return null;
  }
}

export async function setPersistedSessionSettings(settings: SessionSettings): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Best-effort: a troca em runtime já aconteceu; só a persistência falhou.
  }
}
