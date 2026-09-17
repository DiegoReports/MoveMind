// T034 — testes do hook `useFriendSession`. `presence-service` e `session-broadcast-service`
// são mockados por inteiro (a integração real de cada um já tem cobertura própria em
// `presence-service.test.ts`/`session-broadcast-service.test.ts`); aqui o que importa é o
// WIRING: como o hook liga presença → descoberta de sessão → canal de métricas/estado.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, renderHook } from '@testing-library/react-native';

import type { PresencePayload } from '@/features/presence/presence-service';
import type { SessionMetrics } from '@/features/session/metrics-calculator';
import type {
  WatchSessionBroadcastEvents,
  WatchSessionBroadcastHandle,
} from '@/features/session/session-broadcast-service';
import { useFriendSession } from '@/features/session/use-friend-session';

type OnPresenceChange = (payload: PresencePayload | null) => void;

const mockPresenceStop = jest.fn();
const mockWatchFriendPresence =
  jest.fn<(friendId: string, onChange: OnPresenceChange) => { stop: () => void }>();

jest.mock('@/features/presence/presence-service', () => ({
  watchFriendPresence: (friendId: string, onChange: OnPresenceChange) =>
    mockWatchFriendPresence(friendId, onChange),
}));

const mockSessionStop = jest.fn();
const mockWatchSessionBroadcast =
  jest.fn<
    (sessionId: string, events: WatchSessionBroadcastEvents) => WatchSessionBroadcastHandle
  >();

jest.mock('@/features/session/session-broadcast-service', () => ({
  watchSessionBroadcast: (sessionId: string, events: WatchSessionBroadcastEvents) =>
    mockWatchSessionBroadcast(sessionId, events),
}));

describe('useFriendSession', () => {
  beforeEach(() => {
    mockPresenceStop.mockReset();
    mockWatchFriendPresence.mockReset().mockReturnValue({ stop: mockPresenceStop });
    mockSessionStop.mockReset();
    mockWatchSessionBroadcast
      .mockReset()
      .mockReturnValue({ stop: mockSessionStop } as WatchSessionBroadcastHandle);
  });

  it('assina a presença do amigo ao montar; sessionId/activityType/status/metrics começam nulos', async () => {
    const { result } = await renderHook(() => useFriendSession('friend-1'));

    expect(mockWatchFriendPresence).toHaveBeenCalledWith('friend-1', expect.any(Function));
    expect(result.current).toEqual({
      sessionId: null,
      activityType: null,
      status: null,
      metrics: null,
      channelError: null,
      isTakingTooLong: false,
    });
  });

  it('quando a presença revela uma sessão, expõe sessionId/activityType e assina o canal', async () => {
    const { result } = await renderHook(() => useFriendSession('friend-1'));
    const onPresenceChange = mockWatchFriendPresence.mock.calls[0]?.[1];

    await act(async () => {
      onPresenceChange?.({ activityType: 'corrida', sessionId: 'session-1' });
    });

    expect(result.current.sessionId).toBe('session-1');
    expect(result.current.activityType).toBe('corrida');
    expect(mockWatchSessionBroadcast).toHaveBeenCalledWith(
      'session-1',
      expect.objectContaining({ onMetrics: expect.any(Function), onState: expect.any(Function) }),
    );
  });

  it('reflete métricas e estado que chegam do canal da sessão', async () => {
    const { result } = await renderHook(() => useFriendSession('friend-1'));
    const onPresenceChange = mockWatchFriendPresence.mock.calls[0]?.[1];
    await act(async () => {
      onPresenceChange?.({ activityType: 'corrida', sessionId: 'session-1' });
    });
    const events = mockWatchSessionBroadcast.mock.calls[0]?.[1];

    const metrics: SessionMetrics = {
      distanceMeters: 250,
      durationSeconds: 120,
      paceSecondsPerKm: 480,
    };
    await act(async () => {
      events?.onMetrics(metrics);
      events?.onState('pausada');
    });

    expect(result.current.metrics).toEqual(metrics);
    expect(result.current.status).toBe('pausada');
  });

  it('T045(a): amigo encerra enquanto sou espectador — status vira "encerrada" e o hook NÃO fecha o canal sozinho', async () => {
    const { result } = await renderHook(() => useFriendSession('friend-1'));
    const onPresenceChange = mockWatchFriendPresence.mock.calls[0]?.[1];
    await act(async () => {
      onPresenceChange?.({ activityType: 'corrida', sessionId: 'session-1' });
    });
    const events = mockWatchSessionBroadcast.mock.calls[0]?.[1];

    await act(async () => {
      events?.onState('encerrada');
    });

    expect(result.current.status).toBe('encerrada');
    // O hook só troca de canal se a presença revelar um sessionId DIFERENTE (comentário no topo
    // de use-friend-session.ts) — "encerrada" sozinho não é motivo pra parar de observar.
    expect(mockSessionStop).not.toHaveBeenCalled();
    expect(result.current.sessionId).toBe('session-1');
  });

  it('presença nula depois de já ter uma sessão NÃO desliga o canal (continua até "encerrada" ou nova sessão)', async () => {
    const { result } = await renderHook(() => useFriendSession('friend-1'));
    const onPresenceChange = mockWatchFriendPresence.mock.calls[0]?.[1];
    await act(async () => {
      onPresenceChange?.({ activityType: 'corrida', sessionId: 'session-1' });
    });
    expect(mockWatchSessionBroadcast).toHaveBeenCalledTimes(1);

    await act(async () => {
      onPresenceChange?.(null);
    });

    expect(mockSessionStop).not.toHaveBeenCalled();
    expect(result.current.sessionId).toBe('session-1');
  });

  it('presença revelando um novo sessionId troca de canal (para o antigo, assina o novo)', async () => {
    const { result } = await renderHook(() => useFriendSession('friend-1'));
    const onPresenceChange = mockWatchFriendPresence.mock.calls[0]?.[1];
    await act(async () => {
      onPresenceChange?.({ activityType: 'corrida', sessionId: 'session-1' });
    });
    expect(mockWatchSessionBroadcast).toHaveBeenCalledTimes(1);

    await act(async () => {
      onPresenceChange?.({ activityType: 'bike', sessionId: 'session-2' });
    });

    expect(mockSessionStop).toHaveBeenCalledTimes(1);
    expect(mockWatchSessionBroadcast).toHaveBeenCalledTimes(2);
    expect(mockWatchSessionBroadcast).toHaveBeenLastCalledWith('session-2', expect.any(Object));
    expect(result.current.sessionId).toBe('session-2');
    expect(result.current.activityType).toBe('bike');
  });

  it('no unmount, para a presença e o canal da sessão', async () => {
    const { unmount } = await renderHook(() => useFriendSession('friend-1'));
    const onPresenceChange = mockWatchFriendPresence.mock.calls[0]?.[1];
    await act(async () => {
      onPresenceChange?.({ activityType: 'corrida', sessionId: 'session-1' });
    });

    await unmount();

    expect(mockPresenceStop).toHaveBeenCalledTimes(1);
    expect(mockSessionStop).toHaveBeenCalledTimes(1);
  });

  describe('channelError (T047 — bug de campo: falha silenciosa ao assinar o canal da sessão)', () => {
    async function montarComSessao() {
      const { result } = await renderHook(() => useFriendSession('friend-1'));
      const onPresenceChange = mockWatchFriendPresence.mock.calls[0]?.[1];
      await act(async () => {
        onPresenceChange?.({ activityType: 'corrida', sessionId: 'session-1' });
      });
      const events = mockWatchSessionBroadcast.mock.calls[0]?.[1];
      return { result, events };
    }

    it('começa null', async () => {
      const { result } = await renderHook(() => useFriendSession('friend-1'));
      expect(result.current.channelError).toBeNull();
    });

    it('onSubscribed(CHANNEL_ERROR, erro) vira a mensagem do erro', async () => {
      const { result, events } = await montarComSessao();

      await act(async () => {
        events?.onSubscribed?.('CHANNEL_ERROR', new Error('negado pela RLS'));
      });

      expect(result.current.channelError).toBe('negado pela RLS');
    });

    it('onSubscribed(TIMED_OUT) sem erro vira uma mensagem padrão', async () => {
      const { result, events } = await montarComSessao();

      await act(async () => {
        events?.onSubscribed?.('TIMED_OUT');
      });

      expect(result.current.channelError).toMatch(/TIMED_OUT/);
    });

    it('onSubscribed(SUBSCRIBED) depois de um erro anterior limpa channelError (reconexão)', async () => {
      const { result, events } = await montarComSessao();

      await act(async () => {
        events?.onSubscribed?.('CHANNEL_ERROR', new Error('negado pela RLS'));
      });
      expect(result.current.channelError).toBe('negado pela RLS');

      await act(async () => {
        events?.onSubscribed?.('SUBSCRIBED');
      });

      expect(result.current.channelError).toBeNull();
    });

    it('trocar de sessionId reseta channelError para null', async () => {
      const { result, events } = await montarComSessao();
      const onPresenceChange = mockWatchFriendPresence.mock.calls[0]?.[1];

      await act(async () => {
        events?.onSubscribed?.('CHANNEL_ERROR', new Error('negado pela RLS'));
      });
      expect(result.current.channelError).toBe('negado pela RLS');

      await act(async () => {
        onPresenceChange?.({ activityType: 'bike', sessionId: 'session-2' });
      });

      expect(result.current.channelError).toBeNull();
    });
  });

  describe('isTakingTooLong (T047 — dica de "demorando mais que o esperado")', () => {
    beforeEach(() => {
      jest.useFakeTimers();
    });

    afterEach(() => {
      jest.clearAllTimers();
      jest.useRealTimers();
    });

    it('começa false', async () => {
      const { result } = await renderHook(() => useFriendSession('friend-1'));
      expect(result.current.isTakingTooLong).toBe(false);
    });

    it('vira true depois do timeout com status ainda null', async () => {
      const { result } = await renderHook(() =>
        useFriendSession('friend-1', { connectHintTimeoutMs: 1000 }),
      );
      const onPresenceChange = mockWatchFriendPresence.mock.calls[0]?.[1];
      await act(async () => {
        onPresenceChange?.({ activityType: 'corrida', sessionId: 'session-1' });
      });

      await act(async () => {
        jest.advanceTimersByTime(1000);
      });

      expect(result.current.isTakingTooLong).toBe(true);
    });

    it('nunca vira true se status chegar antes do timeout', async () => {
      const { result } = await renderHook(() =>
        useFriendSession('friend-1', { connectHintTimeoutMs: 1000 }),
      );
      const onPresenceChange = mockWatchFriendPresence.mock.calls[0]?.[1];
      await act(async () => {
        onPresenceChange?.({ activityType: 'corrida', sessionId: 'session-1' });
      });
      const events = mockWatchSessionBroadcast.mock.calls[0]?.[1];

      await act(async () => {
        events?.onState('ativa');
      });
      await act(async () => {
        jest.advanceTimersByTime(1000);
      });

      expect(result.current.isTakingTooLong).toBe(false);
    });

    it('trocar de sessionId reinicia a contagem', async () => {
      const { result } = await renderHook(() =>
        useFriendSession('friend-1', { connectHintTimeoutMs: 1000 }),
      );
      const onPresenceChange = mockWatchFriendPresence.mock.calls[0]?.[1];
      await act(async () => {
        onPresenceChange?.({ activityType: 'corrida', sessionId: 'session-1' });
      });

      await act(async () => {
        jest.advanceTimersByTime(600);
      });
      await act(async () => {
        onPresenceChange?.({ activityType: 'bike', sessionId: 'session-2' });
      });
      await act(async () => {
        jest.advanceTimersByTime(600);
      });

      // 600+600 = 1200ms > 1000ms, mas a troca de sessionId reiniciou a contagem — ainda não
      // deveria ter completado os 1000ms desde a troca.
      expect(result.current.isTakingTooLong).toBe(false);

      await act(async () => {
        jest.advanceTimersByTime(400);
      });
      expect(result.current.isTakingTooLong).toBe(true);
    });

    it('aceita connectHintTimeoutMs customizado via opções', async () => {
      const { result } = await renderHook(() =>
        useFriendSession('friend-1', { connectHintTimeoutMs: 200 }),
      );
      const onPresenceChange = mockWatchFriendPresence.mock.calls[0]?.[1];
      await act(async () => {
        onPresenceChange?.({ activityType: 'corrida', sessionId: 'session-1' });
      });

      await act(async () => {
        jest.advanceTimersByTime(200);
      });

      expect(result.current.isTakingTooLong).toBe(true);
    });
  });
});
