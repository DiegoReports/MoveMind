import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

import type { Theme, ThemeId } from './tokens';
import { defaultThemeId, themes } from './tokens';
import { setPersistedThemeId } from './storage';

export type ThemeContextValue = {
  theme: Theme;
  themeId: ThemeId;
  /** Troca o tema em runtime e persiste a escolha (T007 — Configurações → Tema). */
  setThemeId: (themeId: ThemeId) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export type ThemeProviderProps = {
  children: ReactNode;
  /**
   * Tema inicial já resolvido (ex.: pela preferência persistida, lida antes do primeiro
   * render pelo `RootLayout` — mesmo padrão usado para segurar a splash screen até as fontes
   * carregarem). Omitir usa `defaultThemeId` (Minimalista, padrão do MVP).
   */
  initialThemeId?: ThemeId;
};

export function ThemeProvider({ children, initialThemeId }: ThemeProviderProps) {
  const [themeId, setThemeIdState] = useState<ThemeId>(initialThemeId ?? defaultThemeId);

  const setThemeId = useCallback((next: ThemeId) => {
    setThemeIdState(next);
    void setPersistedThemeId(next);
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({ theme: themes[themeId], themeId, setThemeId }),
    [themeId, setThemeId],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

/** Tema ativo + trocador. Lança se usado fora de `ThemeProvider` (erro de composição, não runtime). */
export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme() precisa ser usado dentro de <ThemeProvider>.');
  }
  return ctx;
}
