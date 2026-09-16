// T038 — testes do reducer de recepção de incentivos (TDD, escrito ANTES de
// `incentive-queue.ts` existir — constitution §9; mesmo espírito de `state-machine.test.ts`).
// Cobre a janela de frescor (~5s, plan §2.1) e a fila/ordenação por timestamp quando incentivos
// chegam quase juntos (plan §6, "fila de reprodução").
import { describe, expect, it } from '@jest/globals';

import {
  createInitialIncentiveQueueState,
  incentiveQueueReducer,
  INCENTIVE_FRESHNESS_WINDOW_MS,
  type ReceivedIncentive,
} from '@/features/incentives/incentive-queue';

function incentivo(overrides: Partial<ReceivedIncentive> = {}): ReceivedIncentive {
  return {
    incentiveId: 'inc-1',
    senderId: 'friend-1',
    type: 'bora',
    sentAt: new Date(0).toISOString(),
    ...overrides,
  };
}

describe('incentiveQueueReducer', () => {
  it('estado inicial: sem incentivo atual, fila vazia, contador zerado', () => {
    const estado = createInitialIncentiveQueueState();
    expect(estado.current).toBeNull();
    expect(estado.pending).toEqual([]);
    expect(estado.totalReceivedThisSession).toBe(0);
    expect(estado.feed).toEqual([]);
  });

  it('item fresco isolado vira `current` imediatamente', () => {
    const inicial = createInitialIncentiveQueueState();
    const inc = incentivo({ sentAt: new Date(1_000).toISOString() });

    const estado = incentiveQueueReducer(inicial, { type: 'RECEIVED', incentive: inc, now: 2_000 });

    expect(estado.current).toEqual(inc);
    expect(estado.pending).toEqual([]);
  });

  it('item obsoleto (fora da janela de frescor) nunca vira `current`, mas conta no total e no feed', () => {
    const inicial = createInitialIncentiveQueueState();
    const inc = incentivo({ sentAt: new Date(0).toISOString() });
    const now = INCENTIVE_FRESHNESS_WINDOW_MS + 1_000;

    const estado = incentiveQueueReducer(inicial, { type: 'RECEIVED', incentive: inc, now });

    expect(estado.current).toBeNull();
    expect(estado.pending).toEqual([]);
    expect(estado.totalReceivedThisSession).toBe(1);
    expect(estado.feed).toEqual([inc]);
  });

  it('item exatamente na borda da janela (now - sentAt === TTL) ainda conta como fresco', () => {
    const inicial = createInitialIncentiveQueueState();
    const inc = incentivo({ sentAt: new Date(0).toISOString() });

    const estado = incentiveQueueReducer(inicial, {
      type: 'RECEIVED',
      incentive: inc,
      now: INCENTIVE_FRESHNESS_WINDOW_MS,
    });

    expect(estado.current).toEqual(inc);
  });

  it('todo RECEIVED incrementa o total e prefixa o feed, mesmo quando fresco', () => {
    const inicial = createInitialIncentiveQueueState();
    const inc = incentivo();

    const estado = incentiveQueueReducer(inicial, { type: 'RECEIVED', incentive: inc, now: 0 });

    expect(estado.totalReceivedThisSession).toBe(1);
    expect(estado.feed).toEqual([inc]);
  });

  it('dois itens quase simultâneos chegando FORA de ordem entram na fila ordenados por sentAt', () => {
    let estado = createInitialIncentiveQueueState();
    const primeiro = incentivo({ incentiveId: 'inc-1', sentAt: new Date(1_000).toISOString() });
    const segundo = incentivo({ incentiveId: 'inc-2', sentAt: new Date(1_500).toISOString() });

    // "segundo" (sentAt mais novo) chega ANTES de "primeiro" na rede — mesmo assim a fila deve
    // reordenar por sentAt, não por ordem de chegada.
    estado = incentiveQueueReducer(estado, { type: 'RECEIVED', incentive: segundo, now: 2_000 });
    estado = incentiveQueueReducer(estado, { type: 'RECEIVED', incentive: primeiro, now: 2_000 });

    expect(estado.current).toEqual(segundo);
    expect(estado.pending).toEqual([primeiro]);
  });

  it('PLAYBACK_FINISHED promove o próximo item fresco da fila', () => {
    let estado = createInitialIncentiveQueueState();
    const primeiro = incentivo({ incentiveId: 'inc-1', sentAt: new Date(1_000).toISOString() });
    const segundo = incentivo({ incentiveId: 'inc-2', sentAt: new Date(1_500).toISOString() });
    estado = incentiveQueueReducer(estado, { type: 'RECEIVED', incentive: primeiro, now: 1_000 });
    estado = incentiveQueueReducer(estado, { type: 'RECEIVED', incentive: segundo, now: 1_500 });

    estado = incentiveQueueReducer(estado, { type: 'PLAYBACK_FINISHED', now: 1_600 });

    expect(estado.current).toEqual(segundo);
    expect(estado.pending).toEqual([]);
  });

  it('PLAYBACK_FINISHED sem mais nada na fila deixa `current` nulo', () => {
    let estado = createInitialIncentiveQueueState();
    const inc = incentivo({ sentAt: new Date(0).toISOString() });
    estado = incentiveQueueReducer(estado, { type: 'RECEIVED', incentive: inc, now: 0 });

    estado = incentiveQueueReducer(estado, { type: 'PLAYBACK_FINISHED', now: 100 });

    expect(estado.current).toBeNull();
  });

  it('item que envelhece ESPERANDO na fila é descartado ao ser promovido (reavalia frescor em PLAYBACK_FINISHED)', () => {
    let estado = createInitialIncentiveQueueState();
    const primeiro = incentivo({ incentiveId: 'inc-1', sentAt: new Date(0).toISOString() });
    const segundo = incentivo({ incentiveId: 'inc-2', sentAt: new Date(500).toISOString() });
    estado = incentiveQueueReducer(estado, { type: 'RECEIVED', incentive: primeiro, now: 0 });
    estado = incentiveQueueReducer(estado, { type: 'RECEIVED', incentive: segundo, now: 500 });

    // "primeiro" (o que estava tocando) demorou muito pra terminar — quando termina, "segundo"
    // já envelheceu além da janela de frescor (500 + TTL + 1) mesmo tendo entrado fresco.
    estado = incentiveQueueReducer(estado, {
      type: 'PLAYBACK_FINISHED',
      now: 500 + INCENTIVE_FRESHNESS_WINDOW_MS + 1,
    });

    expect(estado.current).toBeNull();
    expect(estado.pending).toEqual([]);
  });

  it('T045(c): dois incentivos quase simultâneos de torcedores DIFERENTES não se atropelam (fan-out)', () => {
    let estado = createInitialIncentiveQueueState();
    const doAmigo1 = incentivo({
      incentiveId: 'inc-1',
      senderId: 'friend-1',
      sentAt: new Date(1_000).toISOString(),
    });
    const doAmigo2 = incentivo({
      incentiveId: 'inc-2',
      senderId: 'friend-2',
      sentAt: new Date(1_050).toISOString(),
    });

    estado = incentiveQueueReducer(estado, { type: 'RECEIVED', incentive: doAmigo1, now: 1_100 });
    estado = incentiveQueueReducer(estado, { type: 'RECEIVED', incentive: doAmigo2, now: 1_100 });

    expect(estado.current).toEqual(doAmigo1);
    expect(estado.pending).toEqual([doAmigo2]);
    expect(estado.totalReceivedThisSession).toBe(2);
    // Mais recente primeiro.
    expect(estado.feed).toEqual([doAmigo2, doAmigo1]);
  });

  it('descarta em cascata múltiplos itens obsoletos na fila até achar um fresco ou esvaziar', () => {
    let estado = createInitialIncentiveQueueState();
    const primeiro = incentivo({ incentiveId: 'inc-1', sentAt: new Date(0).toISOString() });
    const segundo = incentivo({ incentiveId: 'inc-2', sentAt: new Date(100).toISOString() });
    const terceiro = incentivo({
      incentiveId: 'inc-3',
      sentAt: new Date(100 + INCENTIVE_FRESHNESS_WINDOW_MS + 500).toISOString(),
    });
    estado = incentiveQueueReducer(estado, { type: 'RECEIVED', incentive: primeiro, now: 0 });
    estado = incentiveQueueReducer(estado, { type: 'RECEIVED', incentive: segundo, now: 100 });
    estado = incentiveQueueReducer(estado, {
      type: 'RECEIVED',
      incentive: terceiro,
      now: 100 + INCENTIVE_FRESHNESS_WINDOW_MS + 500,
    });

    // No momento em que "primeiro" termina de tocar, tanto "segundo" quanto "terceiro" (que
    // entrou bem depois) precisam ser reavaliados — só "terceiro" ainda está fresco.
    estado = incentiveQueueReducer(estado, {
      type: 'PLAYBACK_FINISHED',
      now: 100 + INCENTIVE_FRESHNESS_WINDOW_MS + 501,
    });

    expect(estado.current).toEqual(terceiro);
    expect(estado.pending).toEqual([]);
  });
});
