// Botão de play/pause — controle principal da tela de sessão (pausar/retomar, T020/C2 da
// spec: toque único e sempre reversível). Círculo grande, só ícone, sem texto. Ícone desenhado
// à mão via `react-native-svg` (mesmo precedente do anel de encerrar) porque `theme/icons.ts`
// só define o tipo `IconName` — não há sistema de ícones renderizável ainda (gap conhecido).
import Svg, { Path, Rect } from 'react-native-svg';

import { PressableOpacity } from '@/components/pressable-opacity';
import { useTheme } from '@/theme';

export type PlayPauseButtonProps = {
  /** `true` quando a sessão está "ativa" — mostra o ícone de pausa (tocar pausa). `false`
   * quando "pausada" — mostra o ícone de play (tocar retoma). */
  isPlaying: boolean;
  onPress: () => void;
  accessibilityLabel: string;
};

export function PlayPauseButton({ isPlaying, onPress, accessibilityLabel }: PlayPauseButtonProps) {
  const { theme } = useTheme();
  // Maior que o anel de encerrar (`6xl` = 64) — é o controle principal da tela agora.
  const diameter = theme.spacing['7xl'];
  const iconSize = diameter * 0.4;

  return (
    <PressableOpacity
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={{
        width: diameter,
        height: diameter,
        borderRadius: theme.radii.full,
        backgroundColor: theme.colors.accent,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Svg width={iconSize} height={iconSize} viewBox="0 0 24 24">
        {isPlaying ? (
          <>
            <Rect x={5} y={4} width={5} height={16} rx={1} fill={theme.colors.onAccent} />
            <Rect x={14} y={4} width={5} height={16} rx={1} fill={theme.colors.onAccent} />
          </>
        ) : (
          <Path d="M7 4 L20 12 L7 20 Z" fill={theme.colors.onAccent} />
        )}
      </Svg>
    </PressableOpacity>
  );
}
