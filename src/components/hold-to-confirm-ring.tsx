// T021 — anel de "segurar para confirmar": progresso circular (SVG) animado com
// `react-native-reanimated` + háptico (`expo-haptics`). Regra de segurança nº 1 do app
// (constitution: "um toque nunca encerra") — soltar antes do fim do hold configurado cancela,
// sempre, sem exceção.
//
// Reservado só para ENCERRAR a sessão — destravar a tela (T022) usa `HoldToFillButton`
// (barra retangular, não anel). A lógica de timing/cancelamento/hápticos é compartilhada via
// `useHoldGesture`; este arquivo só sabe desenhar o círculo.
import { Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import Animated, { useAnimatedProps } from 'react-native-reanimated';

import { PressableOpacity } from '@/components/pressable-opacity';
import { borderWidth, textStyle, useTheme } from '@/theme';
import type { Theme } from '@/theme';
import { useHoldGesture, DEFAULT_HOLD_DURATION_MS } from './use-hold-gesture';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export type HoldToConfirmRingProps = {
  /** Texto ao lado do anel (ex. "Segure para encerrar"). */
  label: string;
  accessibilityLabel: string;
  /** Duração do hold até completar, em ms. Default: `DEFAULT_HOLD_DURATION_MS`. */
  durationMs?: number;
  /** Disparado no `onPressIn` — o consumidor decide o que "iniciar o hold" significa. */
  onHoldStart?: () => void;
  /** Disparado se soltar antes do fim do hold. */
  onHoldCancel?: () => void;
  /** Disparado quando o hold completa 100% sem soltar. */
  onHoldComplete: () => void;
};

/**
 * Geometria do anel. Diâmetro reaproveita o mesmo token de espaçamento já usado como altura
 * mínima de alvo de toque acessível em `ActionButton` (`sessao/[id].tsx`, T020 —
 * `theme.spacing['5xl']` = 48); aqui o degrau seguinte da escala, `6xl` = 64, porque o anel
 * precisa ser grande o bastante para o progresso girando ser legível. Espessura do traço =
 * `spacing.xs`. Espaçamento é uma escala só, igual nos dois temas — não faz parte do "sistema
 * visual próprio" de cada tema (ver `theme/spacing.ts`) — então esta geometria não muda entre
 * Minimalista e Esportivo; só a cor do traço (`danger`, ação destrutiva) é theme-aware.
 */
function ringGeometry(theme: Theme) {
  const diameter = theme.spacing['6xl'];
  const strokeWidth = theme.spacing.xs;
  const radius = (diameter - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  return { diameter, strokeWidth, radius, circumference };
}

export function HoldToConfirmRing({
  label,
  accessibilityLabel,
  durationMs = DEFAULT_HOLD_DURATION_MS,
  onHoldStart,
  onHoldCancel,
  onHoldComplete,
}: HoldToConfirmRingProps) {
  const { theme } = useTheme();
  const { diameter, strokeWidth, radius, circumference } = ringGeometry(theme);
  const center = diameter / 2;
  // Único consumidor restante é "encerrar" — cor fixa de ação destrutiva/irreversível
  // (constitution §6: `danger` é a cor semântica disso nos dois temas).
  const color = theme.colors.danger;

  const { progress, onPressIn, onPressOut } = useHoldGesture({
    durationMs,
    onHoldStart,
    onHoldCancel,
    onHoldComplete,
  });

  const animatedCircleProps = useAnimatedProps(() => ({
    // `progress` 0→1 vira offset circumference→0 (0% visível → 100% fechado).
    strokeDashoffset: circumference * (1 - progress.value),
  }));

  return (
    <PressableOpacity
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint="Mantenha pressionado até completar para confirmar"
      style={{
        width: '100%',
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.md,
        // Alvo de toque acessível: a área inteira do controle é pressionável, não só o círculo
        // do anel — mesmo token de altura mínima usado em `ActionButton` (T020).
        minHeight: theme.spacing['5xl'],
        borderRadius: theme.radii.md,
        paddingHorizontal: theme.spacing.lg,
        paddingVertical: theme.spacing.sm,
        backgroundColor: theme.colors.surface,
        borderWidth: borderWidth(theme),
        borderColor: color,
      }}
    >
      <View style={{ width: diameter, height: diameter }}>
        <Svg width={diameter} height={diameter}>
          {/* Trilha estática — usa `border` do tema (hairline discreto no Minimalista, traço
              forte igual à Tinta no Esportivo), coerente com toda outra borda desta tela. */}
          <Circle
            cx={center}
            cy={center}
            r={radius}
            stroke={theme.colors.border}
            strokeWidth={strokeWidth}
            fill="none"
          />
          {/* Progresso animado — gira a partir das 12h (`rotation={-90}`), preenche em sentido
              horário conforme `progress` anima de `0` a `1`. */}
          <AnimatedCircle
            cx={center}
            cy={center}
            r={radius}
            stroke={color}
            strokeWidth={strokeWidth}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={`${circumference}, ${circumference}`}
            animatedProps={animatedCircleProps}
            rotation={-90}
            originX={center}
            originY={center}
          />
        </Svg>
      </View>
      <Text style={[textStyle(theme, 'button'), { color, flexShrink: 1 }]}>{label}</Text>
    </PressableOpacity>
  );
}
