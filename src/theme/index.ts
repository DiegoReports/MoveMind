/**
 * `@/theme` — único ponto de entrada da camada de tokens (T006) e do provider/hook de tema
 * em runtime (T007).
 *
 * Uso esperado em telas/componentes: `const { theme } = useTheme();` dentro de um
 * `<ThemeProvider>` (montado uma vez no `RootLayout`). Não importar os arquivos internos
 * (`colors.ts`, `typography.ts` etc.) direto de fora de `src/theme/` — isso é o que mantém
 * "sem cor hard-coded por tela" verdadeiro: telas só enxergam o `Theme` resolvido, nunca um
 * hex solto.
 */
export { themes, defaultThemeId } from './tokens';
export { minimalistaTheme, esportivoTheme } from './themes';
export { fontAssets } from './fonts';
export { ThemeProvider, useTheme } from './theme-provider';
export type { ThemeContextValue, ThemeProviderProps } from './theme-provider';
export { getPersistedThemeId, setPersistedThemeId } from './storage';
export { textStyle } from './text-style';
export { borderWidth } from './border-width';

export type { Theme, ThemeId } from './tokens';
export type { ThemeColors } from './colors';
export type {
  ThemeTypography,
  FontFamilySet,
  FontRole,
  FontWeightKey,
  LoadedFontFamily,
  TypeScaleEntry,
  TypeScaleStyleKey,
} from './typography';
export type { ThemeSpacing, SpacingKey } from './spacing';
export type { ThemeRadii, RadiusKey } from './radii';
export type { ThemeShadows, ShadowKey, ShadowToken } from './shadows';
export type { IconName, IconToken, ThemeIconMeta } from './icons';
