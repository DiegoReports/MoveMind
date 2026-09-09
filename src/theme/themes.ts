import type { Theme } from './types';
import { impulsoColors, animoColors } from './colors';
import { impulsoTypography, animoTypography } from './typography';
import { spacing } from './spacing';
import { impulsoRadii, animoRadii } from './radii';
import { impulsoShadows, animoShadows } from './shadows';

/**
 * Os dois temas completos, cada um satisfazendo `Theme`. A anotação `: Theme` em ambos é o
 * que garante, em tempo de compilação, que os dois objetos têm exatamente o mesmo formato —
 * se um tema esquecer um campo (ou tiver um a mais), o TypeScript acusa erro aqui.
 */

export const minimalistaTheme: Theme = {
  id: 'minimalista',
  name: 'Minimalista',
  colors: impulsoColors,
  typography: impulsoTypography,
  spacing,
  radii: impulsoRadii,
  shadows: impulsoShadows,
  icons: { style: 'minimalista', defaultSize: 24 },
} as const;

export const esportivoTheme: Theme = {
  id: 'esportivo',
  name: 'Esportivo',
  colors: animoColors,
  typography: animoTypography,
  spacing,
  radii: animoRadii,
  shadows: animoShadows,
  icons: { style: 'esportivo', defaultSize: 24 },
} as const;
