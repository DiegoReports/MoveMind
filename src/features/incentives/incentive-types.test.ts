// Testes de `toIncentiveBroadcastPayload` — achata o envelope do "Broadcast from Database"
// (`realtime.broadcast_changes`, migração `20260915153000_realtime_authorization_session_channel.sql`)
// pro formato normalizado (`IncentiveBroadcastPayload`) que o resto do app consome. Função pura,
// sem mocks necessários.
import { describe, expect, it } from '@jest/globals';

import {
  toIncentiveBroadcastPayload,
  type IncentiveDatabaseBroadcastEnvelope,
} from '@/features/incentives/incentive-types';

function envelope(
  overrides: Partial<IncentiveDatabaseBroadcastEnvelope['record']>,
): IncentiveDatabaseBroadcastEnvelope {
  return {
    record: {
      id: 'inc-1',
      session_id: 'session-1',
      sender_id: 'friend-1',
      recipient_id: 'athlete-1',
      type: 'bora',
      payload: null,
      created_at: '2026-01-01T00:00:00.000Z',
      ...overrides,
    },
    old_record: null,
    operation: 'INSERT',
    table: 'incentives',
    schema: 'public',
  };
}

describe('toIncentiveBroadcastPayload', () => {
  it('#Bora!: payload jsonb null vira um payload achatado sem soundId/url', () => {
    const resultado = toIncentiveBroadcastPayload(envelope({ type: 'bora', payload: null }));

    expect(resultado).toEqual({
      incentiveId: 'inc-1',
      senderId: 'friend-1',
      recipientId: 'athlete-1',
      type: 'bora',
      sentAt: '2026-01-01T00:00:00.000Z',
    });
  });

  it('Som: payload jsonb {soundId} vira soundId achatado', () => {
    const resultado = toIncentiveBroadcastPayload(
      envelope({ type: 'som', payload: { soundId: 'aplausos' } }),
    );

    expect(resultado.soundId).toBe('aplausos');
    expect(resultado.url).toBeUndefined();
  });

  it('Voz: payload jsonb {url} vira url achatado', () => {
    const resultado = toIncentiveBroadcastPayload(
      envelope({ type: 'voz', payload: { url: 'session-1/friend-1/123.m4a' } }),
    );

    expect(resultado.url).toBe('session-1/friend-1/123.m4a');
    expect(resultado.soundId).toBeUndefined();
  });
});
