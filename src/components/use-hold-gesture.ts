// Lógica de "segurar para confirmar" (timing, cancelamento, hápticos), extraída de
// `hold-to-confirm-ring.tsx` pra ser reaproveitada por qualquer visual de hold (o anel de
// encerrar E o botão de preenchimento de destravar). Regra de segurança nº 1 do app
// (constitution: "um toque nunca encerra") — soltar antes do fim do hold configurado cancela,
// sempre, sem exceção.
//
// Não sabe desenhar nada: expõe só `progress` (0 → 1) e os handlers de toque. Cada visual
// decide como consumir o progresso (circunferência de um anel, largura de uma barra, etc.).
import { useCallback, useRef } from 'react';
import * as Haptics from 'expo-haptics';
import {
  Easing,
  cancelAnimation,
  runOnJS,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';

/**
 * Duração default do hold, em ms. T024 (limiares de segurança configuráveis) sobrescreve isso
 * via prop `durationMs` de quem usa o hook, importando esta constante como valor inicial.
 */
export const DEFAULT_HOLD_DURATION_MS = 2000;

/** Duração da animação de "cancelado" (soltou antes do fim) — bem mais curta que o hold em
 * si, de propósito: é o feedback de que a ação foi abortada, precisa ser quase instantâneo. */
const CANCEL_ANIMATION_DURATION_MS = 180;

export interface UseHoldGestureOptions {
  /** Duração do hold até completar, em ms. Default: `DEFAULT_HOLD_DURATION_MS`. */
  durationMs?: number;
  /** Disparado no `onPressIn`. Default: no-op — nem todo consumidor tem uma ação própria pra
   * "iniciar o hold" (ex.: destravar, onde não há estado intermediário no reducer). */
  onHoldStart?: () => void;
  /** Disparado se soltar antes do fim do hold. Default: no-op (mesmo motivo acima). */
  onHoldCancel?: () => void;
  /** Disparado quando o hold completa 100% sem soltar. */
  onHoldComplete: () => void;
}

export interface UseHoldGestureResult {
  /** `0` (nada pressionado) a `1` (hold completo) — cada visual deriva sua própria geometria. */
  progress: SharedValue<number>;
  onPressIn: () => void;
  onPressOut: () => void;
}

const NOOP = () => {};

export function useHoldGesture({
  durationMs = DEFAULT_HOLD_DURATION_MS,
  onHoldStart = NOOP,
  onHoldCancel = NOOP,
  onHoldComplete,
}: UseHoldGestureOptions): UseHoldGestureResult {
  const progress = useSharedValue(0);

  // `true` assim que o hold completa (100%) — consultado no `onPressOut` para não reverter a
  // animação visualmente quando o dedo solta *depois* de o hold já ter fechado (o hold já
  // terminou; soltar nesse instante não é mais um cancelamento, é só tirar o dedo de cima).
  const hasCompletedRef = useRef(false);

  const handleComplete = useCallback(() => {
    hasCompletedRef.current = true;
    // Háptico distinto do toque inicial — confirmação final, sem volta.
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onHoldComplete();
  }, [onHoldComplete]);

  const onPressIn = useCallback(() => {
    hasCompletedRef.current = false;
    // Háptico leve — confirma que o toque começou a ser registrado.
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onHoldStart();

    cancelAnimation(progress);
    // eslint-disable-next-line react-hooks/immutability -- `.value =` é o jeito sancionado do reanimated de atualizar um SharedValue na UI thread (falso positivo do React Compiler).
    progress.value = withTiming(1, { duration: durationMs, easing: Easing.linear }, (finished) => {
      'worklet';
      // `finished === false` quando a animação foi interrompida por `cancelAnimation` (soltou
      // antes do fim) — só dispara a conclusão quando o hold realmente chegou a 100%.
      if (finished) {
        runOnJS(handleComplete)();
      }
    });
  }, [durationMs, handleComplete, onHoldStart, progress]);

  const onPressOut = useCallback(() => {
    // O hold já completou (ver `handleComplete`) — soltar o dedo agora é só o gesto natural de
    // tirar o dedo de um botão que já cumpriu sua função, não um cancelamento. Sem essa
    // checagem, o visual "desfaria" logo depois de ter acabado de completar.
    if (hasCompletedRef.current) return;

    cancelAnimation(progress);
    // eslint-disable-next-line react-hooks/immutability -- ver justificativa acima (onPressIn).
    progress.value = withTiming(0, {
      duration: CANCEL_ANIMATION_DURATION_MS,
      easing: Easing.out(Easing.quad),
    });
    onHoldCancel();
  }, [onHoldCancel, progress]);

  return { progress, onPressIn, onPressOut };
}
