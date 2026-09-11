// T025 — testes de "wiring" da persistência (não é o foco daqui testar o Supabase de verdade;
// isso já tem cobertura própria via pgTAP em supabase/tests/). `@/lib/supabase` é mockado por
// inteiro, mesmo padrão de `metrics-service.test.ts` mockando `expo-location`.
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import type { SessionMetrics } from '@/features/session/metrics-calculator';

import { persistSession } from '@/features/session/session-service';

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

const METRICAS: SessionMetrics = {
  distanceMeters: 1234,
  durationSeconds: 678,
  paceSecondsPerKm: 549,
};

describe('persistSession', () => {
  beforeEach(() => {
    mockGetUser.mockReset();
    mockInsert.mockReset();
    mockFrom.mockReset();
    mockFrom.mockImplementation(() => ({ insert: mockInsert }));
  });

  it('insere em `sessions` com os campos certos, incluindo o athlete_id do usuário logado', async () => {
    mockGetUser.mockResolvedValueOnce({ data: { user: { id: 'user-1' } }, error: null });
    mockInsert.mockResolvedValueOnce({ error: null });

    await persistSession({ id: 'session-1', activityType: 'corrida', metrics: METRICAS });

    expect(mockFrom).toHaveBeenCalledWith('sessions');
    expect(mockInsert).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'session-1',
        athlete_id: 'user-1',
        activity_type: 'corrida',
        state: 'encerrada',
        distance_meters: METRICAS.distanceMeters,
        duration_seconds: METRICAS.durationSeconds,
        pace_seconds_per_km: METRICAS.paceSecondsPerKm,
      }),
    );
  });

  it('lança um erro claro se não houver usuário autenticado', async () => {
    mockGetUser.mockResolvedValueOnce({ data: { user: null }, error: null });

    await expect(
      persistSession({ id: 'session-1', activityType: 'corrida', metrics: METRICAS }),
    ).rejects.toThrow(/autenticado/i);

    expect(mockInsert).not.toHaveBeenCalled();
  });

  it('propaga o erro de auth.getUser()', async () => {
    mockGetUser.mockResolvedValueOnce({ data: { user: null }, error: new Error('sem sessão') });

    await expect(
      persistSession({ id: 'session-1', activityType: 'corrida', metrics: METRICAS }),
    ).rejects.toThrow('sem sessão');

    expect(mockInsert).not.toHaveBeenCalled();
  });

  it('propaga o erro do insert', async () => {
    mockGetUser.mockResolvedValueOnce({ data: { user: { id: 'user-1' } }, error: null });
    mockInsert.mockResolvedValueOnce({ error: new Error('insert falhou') });

    await expect(
      persistSession({ id: 'session-1', activityType: 'corrida', metrics: METRICAS }),
    ).rejects.toThrow('insert falhou');
  });
});
