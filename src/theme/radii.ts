/**
 * Raios de borda — diferem por tema (constitution §6): Minimalista mais arredondado/
 * "respirável"; Esportivo mais anguloso, coerente com o neobrutalismo ("traços fortes").
 * Valores não vêm do protótipo — decisão desta camada de tokens.
 */
export type RadiusKey = 'none' | 'sm' | 'md' | 'lg' | 'xl' | 'full';

export type ThemeRadii = Record<RadiusKey, number>;

// Minimalista: curvas suaves e generosas.
export const impulsoRadii: ThemeRadii = {
  none: 0,
  sm: 6,
  md: 10,
  lg: 16,
  xl: 24,
  full: 9999,
} as const;

// Esportivo: quase reto, só o mínimo pra não cortar o dedo — neobrutalismo é anguloso.
// `full` continua circular nos dois temas (avatares/indicadores redondos não fazem parte do
// vocabulário "anguloso" do neobrutalismo, servem a um propósito à parte).
export const animoRadii: ThemeRadii = {
  none: 0,
  sm: 2,
  md: 4,
  lg: 6,
  xl: 8,
  full: 9999,
} as const;
