import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme';
import type { ShadowKey } from '@/theme';

export type ShadowBoxProps = {
  children: ReactNode;
  /** Nível de sombra do tema ativo (T006: `theme.shadows.sm/md/lg`). Default: `'md'`. */
  shadowKey?: ShadowKey;
  /** Estilo do conteúdo (fundo, padding, borda) — não do bloco de sombra em si. */
  style?: StyleProp<ViewStyle>;
  /** Raio de borda do conteúdo e do bloco de sombra (ficam sincronizados). Default: `theme.radii.md`. */
  borderRadius?: number;
};

/**
 * Sombra do tema ativo, cross-platform (constitution §6: "sombras duras não mapeiam 1:1 no
 * nativo — componente reutilizável"). A técnica é decidida pelo próprio token, não por um
 * `if (theme.id === ...)`:
 * - `shadow.radius === 0` (Esportivo, "dura"): sem equivalente nativo — um bloco sólido da cor
 *   da sombra é desenhado atrás do conteúdo, deslocado por `offsetX/offsetY`. É só posição +
 *   cor (nenhuma API de sombra nativa), então o resultado é pixel-idêntico em iOS/Android por
 *   construção — não existe divergência de plataforma pra essa técnica reproduzir.
 * - `shadow.radius > 0` (Minimalista, "suave"): mapeia bem em `shadow*`/`elevation` nativos.
 */
export function ShadowBox({ children, shadowKey = 'md', style, borderRadius }: ShadowBoxProps) {
  const { theme } = useTheme();
  const shadow = theme.shadows[shadowKey];
  const radius = borderRadius ?? theme.radii.md;

  if (shadow.radius === 0) {
    return (
      <View style={styles.hardWrapper}>
        <View
          pointerEvents="none"
          style={[
            styles.hardShadowLayer,
            {
              top: shadow.offsetY,
              left: shadow.offsetX,
              backgroundColor: shadow.color,
              opacity: shadow.opacity,
              borderRadius: radius,
            },
          ]}
        />
        <View style={[{ borderRadius: radius }, style]}>{children}</View>
      </View>
    );
  }

  return (
    <View
      style={[
        {
          borderRadius: radius,
          shadowColor: shadow.color,
          shadowOffset: { width: shadow.offsetX, height: shadow.offsetY },
          shadowOpacity: shadow.opacity,
          shadowRadius: shadow.radius,
          elevation: shadow.elevation,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  hardWrapper: {
    position: 'relative',
  },
  hardShadowLayer: {
    position: 'absolute',
    width: '100%',
    height: '100%',
  },
});
