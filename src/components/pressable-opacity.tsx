// Substituto do `Pressable` cru pra dar feedback visual de toque (opacidade ao pressionar) SEM
// usar `style` como função — bug conhecido do NativeWind v4.2.6/`react-native-css-interop`
// 0.2.6: como `jsxImportSource: 'nativewind'` intercepta TODO elemento JSX nativo (não só quem
// usa `className`), um `Pressable` com `style` função tem seu valor destruído no meio do
// caminho e acaba recebendo `style={{}}` (ver nativewind/nativewind#1105,
// marklawlor/nativewind#847). `style` como array/objeto sobrevive ao mesmo pipeline — por isso
// o estado de "pressionado" é controlado aqui via `useState`, não via callback do `Pressable`.
import { useState } from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

export type PressableOpacityProps = Omit<PressableProps, 'style'> & {
  style?: StyleProp<ViewStyle>;
  /** Opacidade aplicada enquanto pressionado. Default 0.85 — mesmo valor usado em todo botão. */
  pressedOpacity?: number;
};

export function PressableOpacity({
  style,
  onPressIn,
  onPressOut,
  pressedOpacity = 0.85,
  ...props
}: PressableOpacityProps) {
  const [pressed, setPressed] = useState(false);

  return (
    <Pressable
      {...props}
      onPressIn={(event) => {
        setPressed(true);
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        setPressed(false);
        onPressOut?.(event);
      }}
      style={[style, pressed ? { opacity: pressedOpacity } : null]}
    />
  );
}
