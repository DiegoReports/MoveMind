// T029 — testes do serviço de presença (plan §3.1 "treinando agora"). `@/lib/supabase` é
// mockado por inteiro: o canal Realtime real (`RealtimeChannel`) não roda fora de um app de
// verdade. Decisão de arquitetura (ver tasks.md T030): um canal POR AMIZADE
// (`presence:user:{id}`), não um `presence:friends` único — evita precisar de Realtime
// Authorization (RLS em `realtime.messages`) pra não vazar presença a quem não é amigo.
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { waitFor } from '@testing-library/react-native';

import {
  __resetFriendPresenceRegistryForTests,
  presenceChannelName,
  startPresenceBroadcast,
  watchFriendPresence,
  watchFriendsPresence,
} from '@/features/presence/presence-service';

// O registro de assinaturas compartilhadas de `watchFriendPresence` (T043 fix) é estado de
// módulo — sem isto, um teste que não chama `stop()` vazaria sua entrada pro próximo teste que
// reusar o mesmo `friendId`. Roda antes do `beforeEach` de cada describe (hooks de fora pra
// dentro), então toda entrada de um teste anterior já some antes do próximo `beforeEach` montar
// o mock do canal.
beforeEach(() => {
  __resetFriendPresenceRegistryForTests();
});

type SubscribeCallback = (status: string) => void;
type PresenceEventCallback = () => void;

interface MockChannel {
  on: ReturnType<typeof jest.fn>;
  subscribe: ReturnType<typeof jest.fn>;
  track: ReturnType<typeof jest.fn>;
  untrack: ReturnType<typeof jest.fn>;
  presenceState: ReturnType<typeof jest.fn>;
  _subscribeCallback?: SubscribeCallback;
  _presenceSyncCallback?: PresenceEventCallback;
}

function createMockChannel(): MockChannel {
  const channel: MockChannel = {
    on: jest.fn((_type: string, _filter: unknown, callback: PresenceEventCallback) => {
      channel._presenceSyncCallback = callback;
      return channel;
    }),
    subscribe: jest.fn((callback?: SubscribeCallback) => {
      channel._subscribeCallback = callback;
      return channel;
    }),
    track: jest.fn(() => Promise.resolve('ok')),
    untrack: jest.fn(() => Promise.resolve('ok')),
    presenceState: jest.fn(() => ({})),
  };
  return channel;
}

const mockChannelFn = jest.fn<(topic: string, options?: unknown) => MockChannel>();
const mockRemoveChannel = jest.fn<(channel: unknown) => Promise<'ok'>>();
const mockGetUser =
  jest.fn<() => Promise<{ data: { user: { id: string } | null }; error: Error | null }>>();

jest.mock('@/lib/supabase', () => ({
  supabase: {
    channel: (topic: string, options?: unknown) => mockChannelFn(topic, options),
    removeChannel: (channel: unknown) => mockRemoveChannel(channel),
    auth: { getUser: () => mockGetUser() },
  },
}));

describe('presenceChannelName', () => {
  it('gera um nome de canal por usuário, não um canal único compartilhado', () => {
    expect(presenceChannelName('user-1')).toBe('presence:user:user-1');
    expect(presenceChannelName('user-2')).toBe('presence:user:user-2');
  });
});

describe('startPresenceBroadcast', () => {
  let channel: MockChannel;

  beforeEach(() => {
    channel = createMockChannel();
    mockChannelFn.mockReset().mockReturnValue(channel);
    mockRemoveChannel.mockReset().mockResolvedValue('ok');
    mockGetUser.mockReset();
  });

  it('lança um erro claro se não houver usuário autenticado (sem assinar canal nenhum)', async () => {
    mockGetUser.mockResolvedValueOnce({ data: { user: null }, error: null });

    await expect(
      startPresenceBroadcast({ activityType: 'corrida', sessionId: 'session-1' }),
    ).rejects.toThrow(/autenticado/i);

    expect(mockChannelFn).not.toHaveBeenCalled();
  });

  it('assina o canal do próprio usuário e faz track() do payload ao conectar', async () => {
    mockGetUser.mockResolvedValueOnce({ data: { user: { id: 'user-1' } }, error: null });

    const promise = startPresenceBroadcast({ activityType: 'corrida', sessionId: 'session-1' });

    // `getUser()` resolve numa microtask antes do `channel.subscribe()` de verdade acontecer —
    // espera o callback existir antes de simular o servidor confirmando a inscrição.
    await waitFor(() => expect(channel._subscribeCallback).toBeDefined());
    channel._subscribeCallback?.('SUBSCRIBED');
    await promise;

    expect(mockChannelFn).toHaveBeenCalledWith(
      'presence:user:user-1',
      expect.objectContaining({ config: expect.objectContaining({ presence: { key: 'user-1' } }) }),
    );
    expect(channel.track).toHaveBeenCalledWith({ activityType: 'corrida', sessionId: 'session-1' });
  });

  it('rejeita se o canal falhar ao assinar (CHANNEL_ERROR)', async () => {
    mockGetUser.mockResolvedValueOnce({ data: { user: { id: 'user-1' } }, error: null });

    const promise = startPresenceBroadcast({ activityType: 'corrida', sessionId: 'session-1' });
    await waitFor(() => expect(channel._subscribeCallback).toBeDefined());
    channel._subscribeCallback?.('CHANNEL_ERROR');

    await expect(promise).rejects.toThrow();
    expect(channel.track).not.toHaveBeenCalled();
  });

  it('stop() faz untrack() e remove o canal', async () => {
    mockGetUser.mockResolvedValueOnce({ data: { user: { id: 'user-1' } }, error: null });

    const promise = startPresenceBroadcast({ activityType: 'corrida', sessionId: 'session-1' });
    await waitFor(() => expect(channel._subscribeCallback).toBeDefined());
    channel._subscribeCallback?.('SUBSCRIBED');
    const handle = await promise;

    await handle.stop();

    expect(channel.untrack).toHaveBeenCalledTimes(1);
    expect(mockRemoveChannel).toHaveBeenCalledWith(channel);
  });

  it('T044: refaz track() a cada SUBSCRIBED subsequente (reconexão), não só na primeira vez', async () => {
    mockGetUser.mockResolvedValueOnce({ data: { user: { id: 'user-1' } }, error: null });

    const promise = startPresenceBroadcast({ activityType: 'corrida', sessionId: 'session-1' });
    await waitFor(() => expect(channel._subscribeCallback).toBeDefined());
    channel._subscribeCallback?.('SUBSCRIBED');
    await promise;
    expect(channel.track).toHaveBeenCalledTimes(1);

    // Simula a lib reconectando sozinha depois de uma queda de rede — o mesmo canal assina de
    // novo, e o `track()` precisa ser refeito (o servidor não lembra do track anterior).
    channel._subscribeCallback?.('SUBSCRIBED');

    await waitFor(() => expect(channel.track).toHaveBeenCalledTimes(2));
    expect(channel.track).toHaveBeenNthCalledWith(2, {
      activityType: 'corrida',
      sessionId: 'session-1',
    });
  });

  it('T044: CHANNEL_ERROR/TIMED_OUT depois da primeira resolução não rejeita nada (a lib já tenta reconectar sozinha)', async () => {
    mockGetUser.mockResolvedValueOnce({ data: { user: { id: 'user-1' } }, error: null });

    const promise = startPresenceBroadcast({ activityType: 'corrida', sessionId: 'session-1' });
    await waitFor(() => expect(channel._subscribeCallback).toBeDefined());
    channel._subscribeCallback?.('SUBSCRIBED');
    await expect(promise).resolves.toBeDefined();

    // Não deve lançar nem ser observável como rejeição — a promise inicial já resolveu.
    expect(() => channel._subscribeCallback?.('CHANNEL_ERROR')).not.toThrow();
    expect(() => channel._subscribeCallback?.('TIMED_OUT')).not.toThrow();
  });
});

describe('watchFriendPresence', () => {
  let channel: MockChannel;

  beforeEach(() => {
    channel = createMockChannel();
    mockChannelFn.mockReset().mockReturnValue(channel);
    mockRemoveChannel.mockReset().mockResolvedValue('ok');
  });

  it('assina o canal do amigo (não o próprio) com presence habilitada', () => {
    watchFriendPresence('friend-1', jest.fn());

    expect(mockChannelFn).toHaveBeenCalledWith(
      'presence:user:friend-1',
      expect.objectContaining({ config: expect.objectContaining({ presence: { enabled: true } }) }),
    );
    expect(channel.subscribe).toHaveBeenCalledTimes(1);
  });

  it('chama onChange com o payload quando o sync de presença reporta alguém tracked', () => {
    const onChange = jest.fn();
    watchFriendPresence('friend-1', onChange);

    channel.presenceState.mockReturnValueOnce({
      'friend-1': [{ activityType: 'bike', sessionId: 'session-9' }],
    });
    channel._presenceSyncCallback?.();

    expect(onChange).toHaveBeenCalledWith({ activityType: 'bike', sessionId: 'session-9' });
  });

  it('chama onChange com null quando o sync reporta presença vazia (amigo saiu)', () => {
    const onChange = jest.fn();
    watchFriendPresence('friend-1', onChange);

    channel.presenceState.mockReturnValueOnce({});
    channel._presenceSyncCallback?.();

    expect(onChange).toHaveBeenCalledWith(null);
  });

  it('stop() remove o canal (sem precisar de untrack — quem observa não fez track)', () => {
    const handle = watchFriendPresence('friend-1', jest.fn());

    handle.stop();

    expect(mockRemoveChannel).toHaveBeenCalledWith(channel);
    expect(channel.untrack).not.toHaveBeenCalled();
  });
});

describe('watchFriendPresence — múltiplos observadores do mesmo tópico (correção do crash T043)', () => {
  // `friend-dedup`: id dedicado, nunca reaproveitado pelos outros testes deste arquivo. O
  // registro de assinaturas compartilhadas (T043 fix) é estado de módulo — este projeto não
  // reseta módulos entre `it`s — então reaproveitar um id usado noutro teste vazaria estado
  // entre casos.
  let channel: MockChannel;

  beforeEach(() => {
    channel = createMockChannel();
    mockChannelFn.mockReset().mockReturnValue(channel);
    mockRemoveChannel.mockReset().mockResolvedValue('ok');
  });

  it('dois observadores independentes do mesmo friendId compartilham UMA assinatura real (não crasha)', () => {
    // Reproduz o cenário do bug: a lista "Treinando agora" da Início e a tela do amigo
    // observando o MESMO friendId ao mesmo tempo. Antes da correção, o segundo `watchFriendPresence`
    // chamaria `channel.on('presence', ...)` de novo num canal já `joined` — e a lib real lança
    // "cannot add `presence` callbacks for ... after `subscribe()`".
    watchFriendPresence('friend-dedup', jest.fn());
    watchFriendPresence('friend-dedup', jest.fn());

    expect(mockChannelFn).toHaveBeenCalledTimes(1);
    expect(channel.on).toHaveBeenCalledTimes(1);
    expect(channel.subscribe).toHaveBeenCalledTimes(1);
  });

  it('um sync entrega o payload para os dois observadores', () => {
    const onChangeA = jest.fn();
    const onChangeB = jest.fn();
    watchFriendPresence('friend-dedup', onChangeA);
    watchFriendPresence('friend-dedup', onChangeB);

    channel.presenceState.mockReturnValueOnce({
      'friend-dedup': [{ activityType: 'corrida', sessionId: 's1' }],
    });
    channel._presenceSyncCallback?.();

    expect(onChangeA).toHaveBeenCalledWith({ activityType: 'corrida', sessionId: 's1' });
    expect(onChangeB).toHaveBeenCalledWith({ activityType: 'corrida', sessionId: 's1' });
  });

  it('observador tardio recebe o estado atual imediatamente, sem esperar o próximo sync — e não renotifica quem já estava observando', () => {
    const onChangeA = jest.fn();
    watchFriendPresence('friend-dedup', onChangeA);

    channel.presenceState.mockReturnValue({
      'friend-dedup': [{ activityType: 'bike', sessionId: 's2' }],
    });
    channel._presenceSyncCallback?.();
    onChangeA.mockClear();

    const onChangeB = jest.fn();
    watchFriendPresence('friend-dedup', onChangeB);

    expect(onChangeB).toHaveBeenCalledWith({ activityType: 'bike', sessionId: 's2' });
    expect(onChangeA).not.toHaveBeenCalled();
  });

  it('parar UM observador não remove o canal enquanto o outro segue ativo, que continua recebendo eventos', () => {
    const onChangeA = jest.fn();
    const onChangeB = jest.fn();
    const handleA = watchFriendPresence('friend-dedup', onChangeA);
    watchFriendPresence('friend-dedup', onChangeB);

    handleA.stop();
    expect(mockRemoveChannel).not.toHaveBeenCalled();

    channel.presenceState.mockReturnValueOnce({
      'friend-dedup': [{ activityType: 'corrida', sessionId: 's3' }],
    });
    channel._presenceSyncCallback?.();

    expect(onChangeB).toHaveBeenCalledWith({ activityType: 'corrida', sessionId: 's3' });
  });

  it('parar o ÚLTIMO observador remove o canal', () => {
    const handleA = watchFriendPresence('friend-dedup', jest.fn());
    const handleB = watchFriendPresence('friend-dedup', jest.fn());

    handleA.stop();
    expect(mockRemoveChannel).not.toHaveBeenCalled();

    handleB.stop();
    expect(mockRemoveChannel).toHaveBeenCalledWith(channel);
  });
});

describe('watchFriendsPresence', () => {
  const channels = new Map<string, MockChannel>();

  beforeEach(() => {
    channels.clear();
    mockRemoveChannel.mockReset().mockResolvedValue('ok');
    mockChannelFn.mockReset().mockImplementation((topic: string) => {
      const channel = createMockChannel();
      channels.set(topic, channel);
      return channel;
    });
  });

  it('observa cada amigo da lista e agrega quem está ativo num Map', () => {
    const onChange = jest.fn();
    watchFriendsPresence(['friend-1', 'friend-2'], onChange);

    channels.get('presence:user:friend-1')?.presenceState.mockReturnValueOnce({
      'friend-1': [{ activityType: 'corrida', sessionId: 's1' }],
    });
    channels.get('presence:user:friend-1')?._presenceSyncCallback?.();

    expect(onChange).toHaveBeenLastCalledWith(
      new Map([['friend-1', { activityType: 'corrida', sessionId: 's1' }]]),
    );

    channels.get('presence:user:friend-2')?.presenceState.mockReturnValueOnce({
      'friend-2': [{ activityType: 'bike', sessionId: 's2' }],
    });
    channels.get('presence:user:friend-2')?._presenceSyncCallback?.();

    expect(onChange).toHaveBeenLastCalledWith(
      new Map([
        ['friend-1', { activityType: 'corrida', sessionId: 's1' }],
        ['friend-2', { activityType: 'bike', sessionId: 's2' }],
      ]),
    );
  });

  it('remove um amigo do Map quando ele para de estar presente', () => {
    const onChange = jest.fn();
    watchFriendsPresence(['friend-1'], onChange);

    const channel = channels.get('presence:user:friend-1')!;
    channel.presenceState.mockReturnValueOnce({
      'friend-1': [{ activityType: 'corrida', sessionId: 's1' }],
    });
    channel._presenceSyncCallback?.();
    expect(onChange).toHaveBeenLastCalledWith(
      new Map([['friend-1', { activityType: 'corrida', sessionId: 's1' }]]),
    );

    channel.presenceState.mockReturnValueOnce({});
    channel._presenceSyncCallback?.();
    expect(onChange).toHaveBeenLastCalledWith(new Map());
  });

  it('stop() encerra a observação de todos os amigos', () => {
    const handle = watchFriendsPresence(['friend-1', 'friend-2'], jest.fn());

    handle.stop();

    expect(mockRemoveChannel).toHaveBeenCalledWith(channels.get('presence:user:friend-1'));
    expect(mockRemoveChannel).toHaveBeenCalledWith(channels.get('presence:user:friend-2'));
  });

  it('lista vazia não assina canal nenhum', () => {
    watchFriendsPresence([], jest.fn());
    expect(mockChannelFn).not.toHaveBeenCalled();
  });
});
