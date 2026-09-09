import { fontAssets } from './fonts';

/**
 * Tipografia dos dois temas (constitution §6).
 *
 * `LoadedFontFamily` é derivado das chaves de `fontAssets` (T005) — não de strings soltas —
 * então um nome de fonte errado aqui é erro de compilação, não bug em runtime.
 */
export type LoadedFontFamily = keyof typeof fontAssets;

/** Pesos semânticos que cada família expõe. Anton só tem a variante Regular (ver abaixo). */
export type FontWeightKey = 'regular' | 'medium' | 'semibold' | 'bold';

export type FontFamilySet = Record<FontWeightKey, LoadedFontFamily>;

/** Papel semântico da fonte: display (títulos grandes), ui (controles/labels) ou body (texto). */
export type FontRole = 'display' | 'ui' | 'body';

export type TypeScaleStyleKey =
  'display' | 'h1' | 'h2' | 'h3' | 'body' | 'bodySmall' | 'caption' | 'button';

export type TypeScaleEntry = {
  /** Qual família (`fontFamily.display/ui/body`) essa entrada da escala usa. */
  role: FontRole;
  weight: FontWeightKey;
  fontSize: number;
  lineHeight: number;
  /** Opcional — omitido quando o espaçamento padrão da fonte já é adequado. */
  letterSpacing?: number;
};

export type ThemeTypography = {
  fontFamily: {
    display: FontFamilySet;
    ui: FontFamilySet;
    body: FontFamilySet;
  };
  scale: Record<TypeScaleStyleKey, TypeScaleEntry>;
};

// Anton (T005) só carrega a variante 400 Regular — não existe Anton "bold"/"semibold" no
// Google Fonts. Os 4 pesos semânticos apontam todos para essa única variante; extrapolação
// necessária para o tipo `FontFamilySet` ficar uniforme entre os 3 papéis (display/ui/body)
// e entre os 2 temas.
const antonDisplay: FontFamilySet = {
  regular: 'Anton_400Regular',
  medium: 'Anton_400Regular',
  semibold: 'Anton_400Regular',
  bold: 'Anton_400Regular',
} as const;

// Tema Minimalista — Space Grotesk (UI) + Manrope (texto); Anton para display (constitution §6).
const spaceGroteskUi: FontFamilySet = {
  regular: 'SpaceGrotesk_400Regular',
  medium: 'SpaceGrotesk_500Medium',
  semibold: 'SpaceGrotesk_600SemiBold',
  bold: 'SpaceGrotesk_700Bold',
} as const;

const manropeBody: FontFamilySet = {
  regular: 'Manrope_400Regular',
  medium: 'Manrope_500Medium',
  semibold: 'Manrope_600SemiBold',
  bold: 'Manrope_700Bold',
} as const;

// Tema Esportivo — Anton (display) + Barlow Semi Condensed (UI/texto) (constitution §6).
// A constituição agrupa UI e texto na mesma família no Esportivo; `ui` e `body` reaproveitam
// o mesmo `FontFamilySet` (diferem na escala de tamanho/peso usada, não na família).
const barlowSemiCondensed: FontFamilySet = {
  regular: 'BarlowSemiCondensed_400Regular',
  medium: 'BarlowSemiCondensed_500Medium',
  semibold: 'BarlowSemiCondensed_600SemiBold',
  bold: 'BarlowSemiCondensed_700Bold',
} as const;

// Escala de tamanhos — valores são decisão desta camada de tokens (não vêm do protótipo).
// Esportivo tende a tamanhos levemente maiores/mais bold, coerente com o neobrutalismo
// ("traços fortes"); Minimalista fica mais contido ("espaço para respirar").

export const impulsoTypography: ThemeTypography = {
  fontFamily: {
    display: antonDisplay,
    ui: spaceGroteskUi,
    body: manropeBody,
  },
  scale: {
    display: { role: 'display', weight: 'regular', fontSize: 40, lineHeight: 46 },
    h1: { role: 'ui', weight: 'bold', fontSize: 28, lineHeight: 34 },
    h2: { role: 'ui', weight: 'semibold', fontSize: 22, lineHeight: 28 },
    h3: { role: 'ui', weight: 'semibold', fontSize: 18, lineHeight: 24 },
    body: { role: 'body', weight: 'regular', fontSize: 16, lineHeight: 24 },
    bodySmall: { role: 'body', weight: 'regular', fontSize: 14, lineHeight: 20 },
    caption: {
      role: 'body',
      weight: 'medium',
      fontSize: 12,
      lineHeight: 16,
      letterSpacing: 0.2,
    },
    button: {
      role: 'ui',
      weight: 'semibold',
      fontSize: 16,
      lineHeight: 20,
      letterSpacing: 0.2,
    },
  },
} as const;

export const animoTypography: ThemeTypography = {
  fontFamily: {
    display: antonDisplay,
    ui: barlowSemiCondensed,
    body: barlowSemiCondensed,
  },
  scale: {
    display: {
      role: 'display',
      weight: 'regular',
      fontSize: 44,
      lineHeight: 48,
      letterSpacing: 0.5,
    },
    h1: { role: 'ui', weight: 'bold', fontSize: 30, lineHeight: 34, letterSpacing: 0.3 },
    h2: { role: 'ui', weight: 'bold', fontSize: 24, lineHeight: 28, letterSpacing: 0.3 },
    h3: { role: 'ui', weight: 'semibold', fontSize: 20, lineHeight: 24 },
    body: { role: 'body', weight: 'regular', fontSize: 16, lineHeight: 22 },
    bodySmall: { role: 'body', weight: 'regular', fontSize: 14, lineHeight: 18 },
    caption: {
      role: 'body',
      weight: 'medium',
      fontSize: 12,
      lineHeight: 16,
      letterSpacing: 0.3,
    },
    button: {
      role: 'ui',
      weight: 'bold',
      fontSize: 16,
      lineHeight: 20,
      letterSpacing: 0.4,
    },
  },
} as const;
