// T033 — testes do broadcast de métricas/estado no canal da sessão (plan §3.1
// `session:{sessionId}`, eventos `metrics`/`state`). `@/lib/supabase` é mockado por inteiro —
// mesmo padrão de `presence-service.test.ts`.
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { waitFor } from '@testing-library/react-native';

import {
  sessionChannelName,
  startSessionBroadcast,
} from '@/features/session/session-broadcast-service';

type SubscribeCallback = (status: string) => void;

interface MockChannel {
  subscribe: ReturnType<typeof jest.fn>;
  send: ReturnType<typeof jest.fn>;
  _subscribeCallback?: SubscribeCallback;
}

function createMockChannel(): MockChannel {
  const channel: MockChannel = {
    subscribe: jest.fn((callback?: SubscribeCallback) => {
      channel._subscribeCallback = callback;
      return channel;
    }),
    send: jest.fn(() => Promise.resolve('ok')),
  };
  return channel;
}

const mockChannelFn = jest.fn<(topic: string, options?: unknown) => MockChannel>();
const mockRemoveChannel = jest.fn<(channel: unknown) => Promise<'ok'>>();

jest.mock('@/lib/supabase', () => ({
  supabase: {
    channel: (topic: string, options?: unknown) => mockChannelFn(topic, options),
    removeChannel: (channel: unknown) => mockRemoveChannel(channel),
  },
}));

describe('sessionChannelName', () => {
  it('gera um nome de canal por sessão', () => {
    expect(sessionChannelName('session-1')).toBe('session:session-1');
  });
});

describe('startSessionBroadcast', () => {
  let channel: MockChannel;

  beforeEach(() => {
    channel = createMockChannel();
    mockChannelFn.mockReset().mockReturnValue(channel);
    mockRemoveChannel.mockReset().mockResolvedValue('ok');
  });

  it('assina o canal da sessão', async () => {
    const promise = startSessionBroadcast('session-1');
    await waitFor(() => expect(channel._subscribeCallback).toBeDefined());
    channel._subscribeCallback?.('SUBSCRIBED');
    await promise;

    expect(mockChannelFn).toHaveBeenCalledWith('session:session-1', undefined);
  });

  it('rejeita se o canal falhar ao assinar', async () => {
    const promise = startSessionBroadcast('session-1');
    await waitFor(() => expect(channel._subscribeCallback).toBeDefined());
    channel._subscribeCallback?.('CHANNEL_ERROR');

    await expect(promise).rejects.toThrow();
  });

  it('sendMetrics() envia um broadcast do evento "metrics" com o payload', async () => {
    const promise = startSessionBroadcast('session-1');
    await waitFor(() => expect(channel._subscribeCallback).toBeDefined());
    channel._subscribeCallback?.('SUBSCRIBED');
    const handle = await promise;

    const metrics = { distanceMeters: 100, durationSeconds: 60, paceSecondsPerKm: 600 };
    handle.sendMetrics(metrics);

    expect(channel.send).toHaveBeenCalledWith({
      type: 'broadcast',
      event: 'metrics',
      payload: metrics,
    });
  });

  it('sendState() envia um broadcast do evento "state" com o status', async () => {
    const promise = startSessionBroadcast('session-1');
    await waitFor(() => expect(channel._subscribeCallback).toBeDefined());
    channel._subscribeCallback?.('SUBSCRIBED');
    const handle = await promise;

    handle.sendState('pausada');

    expect(channel.send).toHaveBeenCalledWith({
      type: 'broadcast',
      event: 'state',
      payload: { status: 'pausada' },
    });
  });

  it('stop() remove o canal', async () => {
    const promise = startSessionBroadcast('session-1');
    await waitFor(() => expect(channel._subscribeCallback).toBeDefined());
    channel._subscribeCallback?.('SUBSCRIBED');
    const handle = await promise;

    await handle.stop();

    expect(mockRemoveChannel).toHaveBeenCalledWith(channel);
  });
});
