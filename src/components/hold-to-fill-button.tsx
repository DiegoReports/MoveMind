// T022 (redesenho) — botão retangular de "segurar para confirmar", pra ações seguras/
// reversíveis que ainda assim exigem hold por segurança (destravar a tela — constitution:
// "destravar também é segurando"). Mesma casca visual do `ActionButton` (`sessao/[id].tsx`),
// mas o fundo preenche de cor conforme o progresso do hold, em vez de um anel circular (esse
// fica reservado só pra encerrar — ver `hold-to-confirm-ring.tsx`).
//
// Duas camadas de texto sobrepostas (uma cor `primary` sobre fundo vazio, outra `onPrimary`
// sobre a camada preenchida) garantem contraste correto do texto nos dois estados — interpolar
// uma única cor de texto ficaria ilegível no meio do preenchimento.
import { useState } from 'react';
import { Text, View, type LayoutChangeEvent } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { PressableOpacity } from '@/components/pressable-opacity';
import { borderWidth, textStyle, useTheme } from '@/theme';
import { useHoldGesture } from './use-hold-gesture';

export type HoldToFillButtonProps = {
  label: string;
  accessibilityLabel: string;
  /** Duração do hold até completar, em ms. Default: `DEFAULT_HOLD_DURATION_MS`. */
  durationMs?: number;
  onHoldStart?: () => void;
  onHoldCancel?: () => void;
  onHoldComplete: () => void;
};

export function HoldToFillButton({
  label,
  accessibilityLabel,
  durationMs,
  onHoldStart,
  onHoldCancel,
  onHoldComplete,
}: HoldToFillButtonProps) {
  const { theme } = useTheme();
  // Largura real do botão (px) — a camada revelada precisa disso pra o texto não se mover
  // conforme o clipping da largura em % cresce (ver comentário no JSX abaixo).
  const [width, setWidth] = useState(0);
  const { progress, onPressIn, onPressOut } = useHoldGesture({
    durationMs,
    onHoldStart,
    onHoldCancel,
    onHoldComplete,
  });

  const revealStyle = useAnimatedStyle(() => ({
    width: `${progress.value * 100}%`,
  }));

  function handleLayout(event: LayoutChangeEvent) {
    setWidth(event.nativeEvent.layout.width);
  }

  return (
    <PressableOpacity
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      onLayout={handleLayout}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint="Mantenha pressionado até completar para confirmar"
      style={{
        width: '100%',
        minHeight: theme.spacing['5xl'],
        borderRadius: theme.radii.md,
        borderWidth: borderWidth(theme),
        borderColor: theme.colors.primary,
        backgroundColor: theme.colors.surface,
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={[textStyle(theme, 'button'), { color: theme.colors.primary }]}>{label}</Text>

      {/* Camada revelada: largura em % (via reanimated) recorta uma `View` filha com a largura
          REAL do botão (px, medida por onLayout) — assim o texto de dentro fica sempre na
          mesma posição/tamanho do texto de baixo, só ficando progressivamente visível da
          esquerda pra direita, em vez de espremer/esticar junto com o corte. */}
      <Animated.View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[
          { position: 'absolute', top: 0, left: 0, bottom: 0, overflow: 'hidden' },
          revealStyle,
        ]}
      >
        <View
          style={{
            width,
            height: '100%',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: theme.colors.primary,
          }}
        >
          <Text style={[textStyle(theme, 'button'), { color: theme.colors.onPrimary }]}>
            {label}
          </Text>
        </View>
      </Animated.View>
    </PressableOpacity>
  );
}
