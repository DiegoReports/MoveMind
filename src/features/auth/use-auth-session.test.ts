// T028 — testes do hook que expõe a sessão de autenticação atual pro gate de rotas
// (`_layout.tsx`). `@/lib/supabase/auth` é mockado por inteiro: a integração real com o
// Supabase (T013) já não tem cobertura própria (é passthrough fino sobre o SDK); aqui o que
// importa é o WIRING do hook (carregamento inicial + reação a mudanças de sessão + cleanup).
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { Session } from '@supabase/supabase-js';

import { useAuthSession } from '@/features/auth/use-auth-session';

const mockGetSession = jest.fn<() => Promise<Session | null>>();
const mockOnAuthStateChange =
  jest.fn<(callback: (session: Session | null) => void) => { unsubscribe: () => void }>();

jest.mock('@/lib/supabase/auth', () => ({
  getSession: () => mockGetSession(),
  onAuthStateChange: (callback: (session: Session | null) => void) =>
    mockOnAuthStateChange(callback),
}));

function fakeSession(userId: string): Session {
  return { access_token: 'token', token_type: 'bearer', user: { id: userId } } as Session;
}

describe('useAuthSession', () => {
  let unsubscribe: ReturnType<typeof jest.fn>;

  beforeEach(() => {
    mockGetSession.mockReset();
    mockOnAuthStateChange.mockReset();
    unsubscribe = jest.fn();
    mockOnAuthStateChange.mockImplementation(() => ({ unsubscribe }));
  });

  it('começa "carregando" (session undefined) antes de getSession() resolver', async () => {
    let resolveGetSession: (session: Session | null) => void = () => {};
    mockGetSession.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveGetSession = resolve;
        }),
    );

    const { result } = await renderHook(() => useAuthSession());
    expect(result.current.session).toBeUndefined();

    await act(async () => {
      resolveGetSession(null);
    });

    expect(result.current.session).toBeNull();
  });

  it('resolve com a sessão retornada por getSession()', async () => {
    const session = fakeSession('user-1');
    mockGetSession.mockResolvedValueOnce(session);

    const { result } = await renderHook(() => useAuthSession());

    await waitFor(() => {
      expect(result.current.session).toBe(session);
    });
  });

  it('trata erro de getSession() como "não autenticado" (fail closed), sem travar em carregando', async () => {
    mockGetSession.mockRejectedValueOnce(new Error('falha de rede'));

    const { result } = await renderHook(() => useAuthSession());

    await waitFor(() => {
      expect(result.current.session).toBeNull();
    });
  });

  it('atualiza quando onAuthStateChange dispara (ex.: login depois de montar)', async () => {
    mockGetSession.mockResolvedValueOnce(null);

    const { result } = await renderHook(() => useAuthSession());
    await waitFor(() => expect(result.current.session).toBeNull());

    const callback = mockOnAuthStateChange.mock.calls[0]?.[0];
    expect(callback).toBeDefined();

    const session = fakeSession('user-2');
    await act(async () => {
      callback?.(session);
    });

    expect(result.current.session).toBe(session);
  });

  it('cancela a inscrição de onAuthStateChange no unmount', async () => {
    mockGetSession.mockResolvedValueOnce(null);

    const { unmount } = await renderHook(() => useAuthSession());
    await unmount();

    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });
});
