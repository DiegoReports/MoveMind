import type { TextStyle } from 'react-native';

import type { Theme } from './types';
import type { TypeScaleStyleKey } from './typography';

/**
 * Resolve família/tamanho/altura de linha de um estilo da escala tipográfica do tema ativo —
 * nunca uma fonte/tamanho soltos por tela ou componente. Cor fica a cargo de quem chama (varia
 * por contexto: texto principal, secundário, sobre botão, etc.).
 *
 * Extraído de `sessao/[id].tsx` (T020) para `src/theme/` quando o anel de "segurar para
 * confirmar" (T021, `components/hold-to-confirm-ring.tsx`) também passou a precisar dele —
 * única implementação, reaproveitada por telas e componentes, em vez de duas cópias que podem
 * divergir.
 */
export function textStyle(theme: Theme, key: TypeScaleStyleKey): TextStyle {
  const entry = theme.typography.scale[key];
  return {
    fontFamily: theme.typography.fontFamily[entry.role][entry.weight],
    fontSize: entry.fontSize,
    lineHeight: entry.lineHeight,
    letterSpacing: entry.letterSpacing,
  };
}
