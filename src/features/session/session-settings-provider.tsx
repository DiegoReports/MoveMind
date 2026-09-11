// T024 — Provider/hook dos limiares configuráveis. Mesmo esqueleto de `src/theme/theme-provider.tsx`
// (T007): estado local + persistência best-effort a cada troca, valor inicial já resolvido
// recebido de fora (quem monta decide como/quando resolver o valor persistido).
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

import {
  DEFAULT_SESSION_SETTINGS,
  setPersistedSessionSettings,
  type SessionSettings,
} from './session-settings-storage';

export type SessionSettingsContextValue = {
  settings: SessionSettings;
  /** Troca os limiares em runtime e persiste a escolha. */
  setSettings: (settings: SessionSettings) => void;
};

const SessionSettingsContext = createContext<SessionSettingsContextValue | null>(null);

export type SessionSettingsProviderProps = {
  children: ReactNode;
  /** Limiares já resolvidos (ex.: pela preferência persistida, lida antes do primeiro render
   * pelo `RootLayout` — mesmo padrão do `ThemeProvider`). Omitir usa `DEFAULT_SESSION_SETTINGS`. */
  initialSettings?: SessionSettings;
};

export function SessionSettingsProvider({
  children,
  initialSettings,
}: SessionSettingsProviderProps) {
  const [settings, setSettingsState] = useState<SessionSettings>(
    initialSettings ?? DEFAULT_SESSION_SETTINGS,
  );

  const setSettings = useCallback((next: SessionSettings) => {
    setSettingsState(next);
    void setPersistedSessionSettings(next);
  }, []);

  const value = useMemo<SessionSettingsContextValue>(
    () => ({ settings, setSettings }),
    [settings, setSettings],
  );

  return (
    <SessionSettingsContext.Provider value={value}>{children}</SessionSettingsContext.Provider>
  );
}

/** Limiares ativos + trocador. Lança se usado fora de `SessionSettingsProvider` (erro de
 * composição, não runtime). */
export function useSessionSettings(): SessionSettingsContextValue {
  const ctx = useContext(SessionSettingsContext);
  if (!ctx) {
    throw new Error('useSessionSettings() precisa ser usado dentro de <SessionSettingsProvider>.');
  }
  return ctx;
}
