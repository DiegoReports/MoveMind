// T036 — testes do serviço de envio de incentivos (TDD).
//
// CORREÇÃO (revisão de segurança pós-T042): `sendIncentive` não faz mais broadcast pelo
// cliente — o evento `incentive` agora é disparado por um trigger no banco ao inserir em
// `incentives` (ver `incentive-service.ts` e a migração
// `20260915153000_realtime_authorization_session_channel.sql`). Esta suíte, portanto, só
// precisa cobrir o insert (mesmo padrão de `session-service.test.ts`); os testes antigos que
// verificavam "insert + channel.send andam juntos" e "insert falha ⇒ nunca faz broadcast" não
// se aplicam mais — a brecha que eles guardavam (broadcast client-side forjável) foi eliminada
// removendo o próprio broadcast do cliente, não só reordenando-o.
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { sendIncentive } from '@/features/incentives/incentive-service';

const mockGetUser =
  jest.fn<() => Promise<{ data: { user: { id: string } | null }; error: Error | null }>>();
const mockInsert = jest.fn<(row: unknown) => Promise<{ error: Error | null }>>();
const mockFrom = jest.fn<(table: string) => { insert: typeof mockInsert }>();

jest.mock('@/lib/supabase', () => ({
  supabase: {
    auth: { getUser: () => mockGetUser() },
    from: (table: string) => mockFrom(table),
  },
}));

beforeEach(() => {
  mockGetUser.mockReset().mockResolvedValue({ data: { user: { id: 'sender-1' } }, error: null });
  mockInsert.mockReset().mockResolvedValue({ error: null });
  mockFrom.mockReset().mockImplementation(() => ({ insert: mockInsert }));
});

describe('sendIncentive', () => {
  it('insere em `incentives` com payload jsonb null para #Bora!', async () => {
    await sendIncentive({ sessionId: 'session-1', recipientId: 'friend-1', type: 'bora' });

    expect(mockFrom).toHaveBeenCalledWith('incentives');
    expect(mockInsert).toHaveBeenCalledWith({
      session_id: 'session-1',
      sender_id: 'sender-1',
      recipient_id: 'friend-1',
      type: 'bora',
      payload: null,
    });
  });

  it('insere com payload jsonb {soundId} para Som', async () => {
    await sendIncentive({
      sessionId: 'session-1',
      recipientId: 'friend-1',
      type: 'som',
      soundId: 'aplausos',
    });

    expect(mockInsert).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'som', payload: { soundId: 'aplausos' } }),
    );
  });

  it('insere com payload jsonb {url} para Voz', async () => {
    await sendIncentive({
      sessionId: 'session-1',
      recipientId: 'friend-1',
      type: 'voz',
      url: 'session-1/sender-1/123.m4a',
    });

    expect(mockInsert).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'voz',
        payload: { url: 'session-1/sender-1/123.m4a' },
      }),
    );
  });

  it('propaga o erro do insert (ex.: RLS rejeitou — sessão não-ativa ou não são amigos)', async () => {
    mockInsert.mockResolvedValueOnce({ error: new Error('sessão não está ativa') });

    await expect(
      sendIncentive({ sessionId: 'session-1', recipientId: 'friend-1', type: 'bora' }),
    ).rejects.toThrow('sessão não está ativa');
  });

  it('lança um erro claro se não houver usuário autenticado', async () => {
    mockGetUser.mockResolvedValueOnce({ data: { user: null }, error: null });

    await expect(
      sendIncentive({ sessionId: 'session-1', recipientId: 'friend-1', type: 'bora' }),
    ).rejects.toThrow(/autenticado/i);

    expect(mockInsert).not.toHaveBeenCalled();
  });

  it('propaga o erro de auth.getUser()', async () => {
    mockGetUser.mockResolvedValueOnce({ data: { user: null }, error: new Error('sem sessão') });

    await expect(
      sendIncentive({ sessionId: 'session-1', recipientId: 'friend-1', type: 'bora' }),
    ).rejects.toThrow('sem sessão');

    expect(mockInsert).not.toHaveBeenCalled();
  });
});
