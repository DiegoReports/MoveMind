// T033 — testes do broadcast de métricas/estado no canal da sessão (plan §3.1
// `session:{sessionId}`, eventos `metrics`/`state`). `@/lib/supabase` é mockado por inteiro —
// mesmo padrão de `presence-service.test.ts`.
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { waitFor } from '@testing-library/react-native';

import {
  __resetSessionBroadcastRegistryForTests,
  sessionChannelName,
  startSessionBroadcast,
  watchSessionBroadcast,
} from '@/features/session/session-broadcast-service';

// O registro de assinaturas compartilhadas de `watchSessionBroadcast` (T043 fix) é estado de
// módulo — sem isto, um teste que não chama `stop()` vazaria sua entrada pro próximo teste que
// reusar o mesmo `sessionId` (mesmo padrão de `presence-service.test.ts`).
beforeEach(() => {
  __resetSessionBroadcastRegistryForTests();
});

type SubscribeCallback = (status: string, error?: Error) => void;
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

  it('duas assinaturas independentes do MESMO sessionId compartilham um canal e recebem os mesmos eventos (correção T043 — sem starvation silenciosa)', () => {
    // CORREÇÃO (T043): este teste substitui o antigo "T045(c) ... sem cross-talk entre si", que
    // forçava `supabase.channel(...)` a devolver um canal PRÓPRIO por chamada — premissa que não
    // reflete o comportamento real da lib (`RealtimeClient.channel(topic)` deduplica por tópico
    // e devolve o MESMO objeto pra um segundo call-site com o mesmo `sessionId`). Por isso o bug
    // real passou despercebido pelo T045 original: como `stop()` de um observador remove o canal
    // de verdade, quem chamasse `stop()` primeiro derrubava o canal por baixo do outro
    // observador — que ficava com uma referência morta e parava de receber `metrics`/`state`
    // silenciosamente (sem erro, sem log). O contrato correto é o oposto do teste antigo: UM
    // canal compartilhado, com fan-out pros dois observadores.
    const onMetricsA = jest.fn();
    const onStateA = jest.fn();
    const onMetricsB = jest.fn();
    const onStateB = jest.fn();

    watchSessionBroadcast('session-1', { onMetrics: onMetricsA, onState: onStateA });
    watchSessionBroadcast('session-1', { onMetrics: onMetricsB, onState: onStateB });

    expect(mockChannelFn).toHaveBeenCalledTimes(1);
    expect(channel.on).toHaveBeenCalledTimes(2); // um .on() por evento ('metrics' e 'state')
    expect(channel.subscribe).toHaveBeenCalledTimes(1);

    const metrics = { distanceMeters: 100, durationSeconds: 60, paceSecondsPerKm: 600 };
    channel._broadcastHandlers.get('metrics')?.({ payload: metrics });
    channel._broadcastHandlers.get('state')?.({ payload: { status: 'pausada' } });

    expect(onMetricsA).toHaveBeenCalledWith(metrics);
    expect(onStateA).toHaveBeenCalledWith('pausada');
    expect(onMetricsB).toHaveBeenCalledWith(metrics);
    expect(onStateB).toHaveBeenCalledWith('pausada');
  });

  it('parar UM observador não remove o canal enquanto o outro segue ativo, que continua recebendo eventos depois disso', () => {
    const onMetricsA = jest.fn();
    const onMetricsB = jest.fn();
    const handleA = watchSessionBroadcast('session-1', {
      onMetrics: onMetricsA,
      onState: jest.fn(),
    });
    watchSessionBroadcast('session-1', { onMetrics: onMetricsB, onState: jest.fn() });

    handleA.stop();
    expect(mockRemoveChannel).not.toHaveBeenCalled();

    const metrics = { distanceMeters: 200, durationSeconds: 90, paceSecondsPerKm: 450 };
    channel._broadcastHandlers.get('metrics')?.({ payload: metrics });

    expect(onMetricsB).toHaveBeenCalledWith(metrics);
  });

  it('parar o ÚLTIMO observador remove o canal', () => {
    const handleA = watchSessionBroadcast('session-1', {
      onMetrics: jest.fn(),
      onState: jest.fn(),
    });
    const handleB = watchSessionBroadcast('session-1', {
      onMetrics: jest.fn(),
      onState: jest.fn(),
    });

    handleA.stop();
    expect(mockRemoveChannel).not.toHaveBeenCalled();

    handleB.stop();
    expect(mockRemoveChannel).toHaveBeenCalledWith(channel);
  });

  it('sem replay: um observador tardio não recebe eventos passados, só os que chegarem depois de entrar', () => {
    const onMetricsA = jest.fn();
    watchSessionBroadcast('session-1', { onMetrics: onMetricsA, onState: jest.fn() });

    const metricsAntigas = { distanceMeters: 50, durationSeconds: 30, paceSecondsPerKm: 600 };
    channel._broadcastHandlers.get('metrics')?.({ payload: metricsAntigas });
    expect(onMetricsA).toHaveBeenCalledWith(metricsAntigas);

    const onMetricsB = jest.fn();
    watchSessionBroadcast('session-1', { onMetrics: onMetricsB, onState: jest.fn() });

    // B não recebe nada retroativo — broadcast é best-effort/sem estado consultável (diferente
    // de presence, que tem `presenceState()`); só eventos futuros.
    expect(onMetricsB).not.toHaveBeenCalled();

    const metricsNovas = { distanceMeters: 60, durationSeconds: 36, paceSecondsPerKm: 600 };
    channel._broadcastHandlers.get('metrics')?.({ payload: metricsNovas });
    expect(onMetricsB).toHaveBeenCalledWith(metricsNovas);
  });

  describe('onSubscribed (T047 — bug de campo: sem isto, era impossível saber se a assinatura de quem observa funcionou)', () => {
    it('repassa SUBSCRIBED via onSubscribed', () => {
      const onSubscribed = jest.fn();
      watchSessionBroadcast('session-1', {
        onMetrics: jest.fn(),
        onState: jest.fn(),
        onSubscribed,
      });

      channel._subscribeCallback?.('SUBSCRIBED');

      expect(onSubscribed).toHaveBeenCalledWith('SUBSCRIBED', undefined);
    });

    it('repassa CHANNEL_ERROR/TIMED_OUT com o erro via onSubscribed', () => {
      const onSubscribed = jest.fn();
      watchSessionBroadcast('session-1', {
        onMetrics: jest.fn(),
        onState: jest.fn(),
        onSubscribed,
      });

      const erro = new Error('negado pela RLS');
      channel._subscribeCallback?.('CHANNEL_ERROR', erro);

      expect(onSubscribed).toHaveBeenCalledWith('CHANNEL_ERROR', erro);
    });

    it('sem events.onSubscribed, nada lança erro', () => {
      watchSessionBroadcast('session-1', { onMetrics: jest.fn(), onState: jest.fn() });

      expect(() => channel._subscribeCallback?.('SUBSCRIBED')).not.toThrow();
    });

    it('um observador que entra DEPOIS do canal já estar SUBSCRIBED recebe o status na hora, sem esperar outro evento', () => {
      watchSessionBroadcast('session-1', { onMetrics: jest.fn(), onState: jest.fn() });
      channel._subscribeCallback?.('SUBSCRIBED');

      const onSubscribedTardio = jest.fn();
      watchSessionBroadcast('session-1', {
        onMetrics: jest.fn(),
        onState: jest.fn(),
        onSubscribed: onSubscribedTardio,
      });

      expect(onSubscribedTardio).toHaveBeenCalledWith('SUBSCRIBED', undefined);
    });

    it('um observador que entra antes de QUALQUER resposta do canal não recebe onSubscribed até ela chegar', () => {
      const onSubscribedCedo = jest.fn();
      watchSessionBroadcast('session-1', {
        onMetrics: jest.fn(),
        onState: jest.fn(),
        onSubscribed: onSubscribedCedo,
      });

      expect(onSubscribedCedo).not.toHaveBeenCalled();
    });
  });
});
