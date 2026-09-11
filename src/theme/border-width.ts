import { StyleSheet } from 'react-native';

import type { Theme } from './types';

/**
 * Espessura de borda por tema: hairline suave (Minimalista) vs traço grosso (Esportivo,
 * neobrutalismo). Decidida pelo próprio token de sombra do tema ativo (`shadows.md.radius === 0`
 * identifica a "sombra dura", assinatura do Esportivo — ver `theme/shadows.ts`), não por um
 * `if (theme.id === ...)` hard-coded por tela.
 *
 * Extraído de `sessao/[id].tsx` (T020) para `src/theme/` pelo mesmo motivo de `text-style.ts`:
 * o anel de "segurar para confirmar" (T021) também precisa da mesma técnica — única
 * implementação, reaproveitada.
 */
export function borderWidth(theme: Theme): number {
  return theme.shadows.md.radius === 0 ? 2 : StyleSheet.hairlineWidth;
}
