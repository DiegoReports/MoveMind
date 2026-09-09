import type { ThemeId } from './theme-id';
import type { Theme } from './types';
import { minimalistaTheme, esportivoTheme } from './themes';

/**
 * Ponto de entrada único da camada de tokens (T006 — "os tokens de ambos os temas existem
 * num único ponto"). `themes` é indexado por `ThemeId`; `satisfies Record<ThemeId, Theme>`
 * garante em tempo de compilação que os dois temas existem, sem duplicar ou faltar id, e sem
 * perder o tipo literal de cada tema individual (diferente de uma anotação `: Record<...>`).
 *
 * Consumo esperado pela T007 (`ThemeProvider`): `themes[themeId]` → `Theme` completo e
 * theme-aware; nenhuma tela deve importar `minimalistaTheme`/`esportivoTheme` diretamente,
 * nem ler cor/fonte/ícone hard-coded.
 */
export const themes = {
  minimalista: minimalistaTheme,
  esportivo: esportivoTheme,
} satisfies Record<ThemeId, Theme>;

/** Tema usado por padrão até o `ThemeProvider` (T007) resolver a preferência do usuário. */
export const defaultThemeId: ThemeId = 'minimalista';

export type { Theme } from './types';
export type { ThemeId } from './theme-id';
