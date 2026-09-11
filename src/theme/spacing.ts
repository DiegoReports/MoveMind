/**
 * Espaçamento — escala compartilhada pelos dois temas.
 *
 * Espaçamento não faz parte do "sistema visual próprio" de cada tema (constitution §6 separa
 * isso de paleta/tipografia/ícones); é estrutural, então há **uma** escala só, em vez de uma
 * por tema. Base 4px (múltiplos de 4, com `sm`/`lg` alinhados a 8/16 por serem os mais usados).
 */
export type SpacingKey =
  'none' | 'xxs' | 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl' | '4xl' | '5xl' | '6xl' | '7xl';

export type ThemeSpacing = Record<SpacingKey, number>;

export const spacing: ThemeSpacing = {
  none: 0,
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  '2xl': 24,
  '3xl': 32,
  '4xl': 40,
  '5xl': 48,
  '6xl': 64,
  '7xl': 88,
} as const;
