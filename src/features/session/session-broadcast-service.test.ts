// T033 — testes do broadcast de métricas/estado no canal da sessão (plan §3.1
// `session:{sessionId}`, eventos `metrics`/`state`). `@/lib/supabase` é mockado por inteiro —
// mesmo padrão de `presence-service.test.ts`.
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { waitFor } from '@testing-library/react-native';

import {
  sessionChannelName,
  startSessionBroadcast,
  watchSessionBroadcast,
} from '@/features/session/session-broadcast-service';

type SubscribeCallback = (status: string) => void;
type BroadcastEventCallback = (message: { payload: unknown }) => void;

interface MockChannel {
  subscribe: ReturnType<typeof jest.fn>;
  send: ReturnType<typeof jest.fn>;
  on: ReturnType<typeof jest.fn>;
  _subscribeCallback?: SubscribeCallback;
  _broadcastHandlers: Map<string, BroadcastEventCallback>;
}

function createMockChannel(): MockChannel {
  const channel: MockChannel = {
    subscribe: jest.fn((callback?: SubscribeCallback) => {
      channel._subscribeCallback = callback;
      return channel;
    }),
    send: jest.fn(() => Promise.resolve('ok')),
    on: jest.fn((_type: string, filter: { event: string }, callback: BroadcastEventCallback) => {
      channel._broadcastHandlers.set(filter.event, callback);
      return channel;
    }),
    _broadcastHandlers: new Map(),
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

    expect(mockChannelFn).toHaveBeenCalledWith('session:session-1', {
      config: { private: true },
    });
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

  it('T038/correção de segurança: achata o envelope do "Broadcast from Database" (trigger) e chama events.onIncentive', async () => {
    const onIncentive = jest.fn();
    const promise = startSessionBroadcast('session-1', { onIncentive });
    await waitFor(() => expect(channel._subscribeCallback).toBeDefined());
    channel._subscribeCallback?.('SUBSCRIBED');
    await promise;

    // Formato real que `realtime.broadcast_changes` produz (o trigger `public.broadcast_incentive`
    // dispara isso ao inserir em `incentives` — não é mais o cliente que monta esse payload).
    const envelope = {
      record: {
        id: 'inc-1',
        session_id: 'session-1',
        sender_id: 'friend-1',
        recipient_id: 'athlete-1',
        type: 'bora',
        payload: null,
        created_at: '2026-01-01T00:00:00.000Z',
      },
      old_record: null,
      operation: 'INSERT',
      table: 'incentives',
      schema: 'public',
    };
    channel._broadcastHandlers.get('incentive')?.({ payload: envelope });

    expect(onIncentive).toHaveBeenCalledWith({
      incentiveId: 'inc-1',
      senderId: 'friend-1',
      recipientId: 'athlete-1',
      type: 'bora',
      sentAt: '2026-01-01T00:00:00.000Z',
    });
  });

  it('T038: sem events.onIncentive, não assina o evento "incentive" (nenhum listener extra)', async () => {
    const promise = startSessionBroadcast('session-1');
    await waitFor(() => expect(channel._subscribeCallback).toBeDefined());
    channel._subscribeCallback?.('SUBSCRIBED');
    await promise;

    expect(channel._broadcastHandlers.has('incentive')).toBe(false);
  });

  it('T044: onResubscribed não é chamado na primeira SUBSCRIBED (que resolve a promise), só nas subsequentes', async () => {
    const onResubscribed = jest.fn();
    const promise = startSessionBroadcast('session-1', { onResubscribed });
    await waitFor(() => expect(channel._subscribeCallback).toBeDefined());
    channel._subscribeCallback?.('SUBSCRIBED');
    await promise;

    expect(onResubscribed).not.toHaveBeenCalled();

    channel._subscribeCallback?.('SUBSCRIBED');
    expect(onResubscribed).toHaveBeenCalledTimes(1);

    channel._subscribeCallback?.('SUBSCRIBED');
    expect(onResubscribed).toHaveBeenCalledTimes(2);
  });

  it('T044: sem events.onResubscribed, reconexões subsequentes não lançam erro', async () => {
    const promise = startSessionBroadcast('session-1');
    await waitFor(() => expect(channel._subscribeCallback).toBeDefined());
    channel._subscribeCallback?.('SUBSCRIBED');
    await promise;

    expect(() => channel._subscribeCallback?.('SUBSCRIBED')).not.toThrow();
  });
});

describe('watchSessionBroadcast', () => {
  let channel: MockChannel;

  beforeEach(() => {
    channel = createMockChannel();
    mockChannelFn.mockReset().mockReturnValue(channel);
    mockRemoveChannel.mockReset().mockResolvedValue('ok');
  });

  it('assina o canal da sessão (mesmo nome de `startSessionBroadcast`) sem esperar SUBSCRIBED', () => {
    watchSessionBroadcast('session-1', { onMetrics: jest.fn(), onState: jest.fn() });

    expect(mockChannelFn).toHaveBeenCalledWith('session:session-1', {
      config: { private: true },
    });
    expect(channel.subscribe).toHaveBeenCalledTimes(1);
  });

  it('chama onMetrics quando chega um broadcast do evento "metrics"', () => {
    const onMetrics = jest.fn();
    watchSessionBroadcast('session-1', { onMetrics, onState: jest.fn() });

    const metrics = { distanceMeters: 100, durationSeconds: 60, paceSecondsPerKm: 600 };
    channel._broadcastHandlers.get('metrics')?.({ payload: metrics });

    expect(onMetrics).toHaveBeenCalledWith(metrics);
  });

  it('chama onState quando chega um broadcast do evento "state"', () => {
    const onState = jest.fn();
    watchSessionBroadcast('session-1', { onMetrics: jest.fn(), onState });

    channel._broadcastHandlers.get('state')?.({ payload: { status: 'pausada' } });

    expect(onState).toHaveBeenCalledWith('pausada');
  });

  it('stop() remove o canal', () => {
    const handle = watchSessionBroadcast('session-1', { onMetrics: jest.fn(), onState: jest.fn() });

    handle.stop();

    expect(mockRemoveChannel).toHaveBeenCalledWith(channel);
  });

  it('T045(c): duas assinaturas independentes (2 torcedores) recebem eventos sem cross-talk entre si', () => {
    // Diferente do `beforeEach` deste describe (canal único compartilhado): aqui cada chamada de
    // `supabase.channel(...)` precisa devolver um canal PRÓPRIO — como aconteceria de verdade com
    // 2 amigos, cada um com sua própria assinatura — pra provar que não há estado mutável
    // compartilhado no módulo que vazaria eventos de um observador para o outro.
    const canais: MockChannel[] = [];
    mockChannelFn.mockReset().mockImplementation(() => {
      const novoCanal = createMockChannel();
      canais.push(novoCanal);
      return novoCanal;
    });

    const onMetricsA = jest.fn();
    const onStateA = jest.fn();
    const onMetricsB = jest.fn();
    const onStateB = jest.fn();

    watchSessionBroadcast('session-1', { onMetrics: onMetricsA, onState: onStateA });
    watchSessionBroadcast('session-1', { onMetrics: onMetricsB, onState: onStateB });

    expect(canais).toHaveLength(2);
    const [canalA, canalB] = canais;

    const metricsA = { distanceMeters: 100, durationSeconds: 60, paceSecondsPerKm: 600 };
    canalA._broadcastHandlers.get('metrics')?.({ payload: metricsA });
    canalA._broadcastHandlers.get('state')?.({ payload: { status: 'pausada' } });

    // Só o observador A recebeu algo até aqui — B não deve ter sido notificado por um evento
    // que chegou no canal de A.
    expect(onMetricsA).toHaveBeenCalledWith(metricsA);
    expect(onStateA).toHaveBeenCalledWith('pausada');
    expect(onMetricsB).not.toHaveBeenCalled();
    expect(onStateB).not.toHaveBeenCalled();

    const metricsB = { distanceMeters: 999, durationSeconds: 12, paceSecondsPerKm: 300 };
    canalB._broadcastHandlers.get('metrics')?.({ payload: metricsB });
    canalB._broadcastHandlers.get('state')?.({ payload: { status: 'ativa' } });

    expect(onMetricsB).toHaveBeenCalledWith(metricsB);
    expect(onStateB).toHaveBeenCalledWith('ativa');
    // A continua só com o que já tinha recebido — não foi afetado pelos eventos de B.
    expect(onMetricsA).toHaveBeenCalledTimes(1);
    expect(onStateA).toHaveBeenCalledTimes(1);
  });
});
