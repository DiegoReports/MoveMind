import type { ThemeId } from './theme-id';
import type { ThemeColors } from './colors';
import type { ThemeTypography } from './typography';
import type { ThemeSpacing } from './spacing';
import type { ThemeRadii } from './radii';
import type { ThemeShadows } from './shadows';
import type { ThemeIconMeta } from './icons';

/**
 * Formato único que os dois temas precisam satisfazer (constitution §6). O `ThemeProvider`
 * da T007 depende de `minimalistaTheme` e `esportivoTheme` terem exatamente esse shape para
 * trocar de tema em runtime sem checagem condicional por tema.
 */
export type Theme = {
  id: ThemeId;
  /** Nome de exibição (ex. em Configurações → Tema). */
  name: string;
  colors: ThemeColors;
  typography: ThemeTypography;
  spacing: ThemeSpacing;
  radii: ThemeRadii;
  shadows: ThemeShadows;
  icons: ThemeIconMeta;
};

export type { ThemeId } from './theme-id';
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
