// T014 — teste trivial: confirma que Jest + Babel (jest-expo) + TS estrito + alias `@/` +
// React Native Testing Library funcionam juntos antes de escrever testes de núcleo (T016+).
import { describe, expect, it } from '@jest/globals';
import { render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { defaultThemeId, themes } from '@/theme';

describe('infra de testes (T014)', () => {
  it('resolve o alias @/ e enxerga os dois temas de T006', () => {
    expect(Object.keys(themes)).toEqual(['minimalista', 'esportivo']);
    expect(themes[defaultThemeId]).toBeDefined();
  });

  it('renderiza um componente React Native com React Native Testing Library', async () => {
    await render(<Text>MoveMind</Text>);
    expect(screen.getByText('MoveMind')).toBeTruthy();
  });
});
