// T032 — testes do hook `useFriendsPresence`. `presence-service` é mockado por inteiro (a
// cobertura de `watchFriendsPresence` em si já existe em `presence-service.test.ts`); aqui o que
// importa é o WIRING do hook — assina quando há amigos, reflete o Map recebido, reassina quando
// a lista muda e cancela ao desmontar (mesmo espírito de `use-auth-session.test.ts`).
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, renderHook } from '@testing-library/react-native';

import { useFriendsPresence } from '@/features/presence/use-friends-presence';
import type { PresencePayload } from '@/features/presence/presence-service';

type OnChange = (presences: ReadonlyMap<string, PresencePayload>) => void;

const mockStop = jest.fn();
const mockWatchFriendsPresence =
  jest.fn<(friendIds: readonly string[], onChange: OnChange) => { stop: () => void }>();

jest.mock('@/features/presence/presence-service', () => ({
  watchFriendsPresence: (friendIds: readonly string[], onChange: OnChange) =>
    mockWatchFriendsPresence(friendIds, onChange),
}));

describe('useFriendsPresence', () => {
  beforeEach(() => {
    mockStop.mockReset();
    mockWatchFriendsPresence.mockReset().mockReturnValue({ stop: mockStop });
  });

  it('lista vazia não observa nada e retorna Map vazio', async () => {
    const { result } = await renderHook(() => useFriendsPresence([]));

    expect(mockWatchFriendsPresence).not.toHaveBeenCalled();
    expect(result.current.presences.size).toBe(0);
  });

  it('observa os amigos informados e reflete o Map recebido de onChange', async () => {
    const { result } = await renderHook(() => useFriendsPresence(['friend-1']));

    expect(mockWatchFriendsPresence).toHaveBeenCalledWith(['friend-1'], expect.any(Function));
    const onChange = mockWatchFriendsPresence.mock.calls[0]?.[1];

    await act(async () => {
      onChange?.(new Map([['friend-1', { activityType: 'corrida', sessionId: 's1' }]]));
    });

    expect(result.current.presences.get('friend-1')).toEqual({
      activityType: 'corrida',
      sessionId: 's1',
    });
  });

  it('para de observar a lista antiga e observa a nova quando friendIds muda', async () => {
    const { rerender } = await renderHook(
      ({ ids }: { ids: readonly string[] }) => useFriendsPresence(ids),
      { initialProps: { ids: ['friend-1'] } },
    );

    expect(mockWatchFriendsPresence).toHaveBeenCalledTimes(1);

    await act(async () => {
      rerender({ ids: ['friend-2'] });
    });

    expect(mockStop).toHaveBeenCalledTimes(1);
    expect(mockWatchFriendsPresence).toHaveBeenCalledTimes(2);
    expect(mockWatchFriendsPresence).toHaveBeenLastCalledWith(['friend-2'], expect.any(Function));
  });

  it('encerra a observação no unmount', async () => {
    const { unmount } = await renderHook(() => useFriendsPresence(['friend-1']));

    await unmount();

    expect(mockStop).toHaveBeenCalledTimes(1);
  });
});
