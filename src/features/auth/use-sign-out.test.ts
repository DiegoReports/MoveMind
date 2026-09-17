// Testes do hook de logout — botão de "Sair da conta" (facilita alternar contas entre
// aparelhos durante os checkpoints humanos P3/P4). `@/lib/supabase/auth` é mockado por inteiro,
// mesmo padrão de `use-auth-session.test.ts`. `Alert.alert` é espionado (não mockado por
// inteiro) pra capturar os botões passados e simular o usuário tocando em "Cancelar"/"Sair".
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';

import { useSignOut } from '@/features/auth/use-sign-out';

const mockSignOut = jest.fn<() => Promise<void>>();

jest.mock('@/lib/supabase/auth', () => ({
  signOut: () => mockSignOut(),
}));

function capturarBotao(spy: jest.SpiedFunction<typeof Alert.alert>, texto: string) {
  const botoes = spy.mock.calls[0]?.[2];
  const botao = botoes?.find((b) => b.text === texto);
  expect(botao).toBeDefined();
  return botao!;
}

describe('useSignOut', () => {
  let alertSpy: jest.SpiedFunction<typeof Alert.alert>;

  beforeEach(() => {
    mockSignOut.mockReset();
    alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  });

  afterEach(() => {
    alertSpy.mockRestore();
  });

  it('confirmSignOut() mostra um Alert com "Cancelar" e "Sair" — signOut() não é chamado antes de confirmar', async () => {
    const { result } = await renderHook(() => useSignOut());

    result.current.confirmSignOut();

    expect(alertSpy).toHaveBeenCalledTimes(1);
    expect(alertSpy.mock.calls[0]?.[0]).toBe('Sair da conta');
    expect(capturarBotao(alertSpy, 'Cancelar').style).toBe('cancel');
    expect(capturarBotao(alertSpy, 'Sair').style).toBe('destructive');
    expect(mockSignOut).not.toHaveBeenCalled();
  });

  it('tocar em "Cancelar" não chama signOut()', async () => {
    const { result } = await renderHook(() => useSignOut());

    result.current.confirmSignOut();
    capturarBotao(alertSpy, 'Cancelar').onPress?.();

    expect(mockSignOut).not.toHaveBeenCalled();
  });

  it('tocar em "Sair" chama signOut(), com signingOut true durante a chamada e false depois', async () => {
    let resolveSignOut: () => void = () => {};
    mockSignOut.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveSignOut = resolve;
        }),
    );

    const { result } = await renderHook(() => useSignOut());
    expect(result.current.signingOut).toBe(false);

    result.current.confirmSignOut();
    await act(async () => {
      capturarBotao(alertSpy, 'Sair').onPress?.();
    });

    await waitFor(() => expect(result.current.signingOut).toBe(true));

    await act(async () => {
      resolveSignOut();
    });

    expect(mockSignOut).toHaveBeenCalledTimes(1);
    expect(result.current.signingOut).toBe(false);
  });

  it('erro do signOut() vira mensagem em error, e signingOut volta a false', async () => {
    mockSignOut.mockRejectedValueOnce(new Error('falha de rede'));

    const { result } = await renderHook(() => useSignOut());

    result.current.confirmSignOut();
    await act(async () => {
      capturarBotao(alertSpy, 'Sair').onPress?.();
    });

    expect(result.current.error).toBe('falha de rede');
    expect(result.current.signingOut).toBe(false);
  });

  it('um signOut() bem-sucedido não deixa nenhum error pendurado', async () => {
    mockSignOut.mockResolvedValueOnce(undefined);

    const { result } = await renderHook(() => useSignOut());

    result.current.confirmSignOut();
    await act(async () => {
      capturarBotao(alertSpy, 'Sair').onPress?.();
    });

    expect(result.current.error).toBeNull();
  });
});
