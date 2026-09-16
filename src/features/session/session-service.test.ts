// T025 — testes de "wiring" da persistência (não é o foco daqui testar o Supabase de verdade;
// isso já tem cobertura própria via pgTAP em supabase/tests/). `@/lib/supabase` é mockado por
// inteiro, mesmo padrão de `metrics-service.test.ts` mockando `expo-location`.
//
// T044 — `persistSession` virou `.upsert(...)` (era `.insert(...)`): a linha de `sessions` pode
// já existir a essa altura, criada por `upsertLiveSessionState` durante o treino (ver achado
// registrado em tasks.md T044 — sem uma linha viva em `sessions`, RLS/Realtime Authorization
// rejeitava toda transmissão de métricas/estado e todo incentivo contra o Supabase real).
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import type { SessionMetrics } from '@/features/session/metrics-calculator';

import { persistSession, upsertLiveSessionState } from '@/features/session/session-service';

const mockGetUser =
  jest.fn<() => Promise<{ data: { user: { id: string } | null }; error: Error | null }>>();
const mockUpsert = jest.fn<(row: unknown) => Promise<{ error: Error | null }>>();
const mockFrom = jest.fn<(table: string) => { upsert: typeof mockUpsert }>();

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
    mockUpsert.mockReset();
    mockFrom.mockReset();
    mockFrom.mockImplementation(() => ({ upsert: mockUpsert }));
  });

  it('faz upsert em `sessions` com os campos certos, incluindo o athlete_id do usuário logado', async () => {
    mockGetUser.mockResolvedValueOnce({ data: { user: { id: 'user-1' } }, error: null });
    mockUpsert.mockResolvedValueOnce({ error: null });

    await persistSession({ id: 'session-1', activityType: 'corrida', metrics: METRICAS });

    expect(mockFrom).toHaveBeenCalledWith('sessions');
    expect(mockUpsert).toHaveBeenCalledWith(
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

    expect(mockUpsert).not.toHaveBeenCalled();
  });

  it('propaga o erro de auth.getUser()', async () => {
    mockGetUser.mockResolvedValueOnce({ data: { user: null }, error: new Error('sem sessão') });

    await expect(
      persistSession({ id: 'session-1', activityType: 'corrida', metrics: METRICAS }),
    ).rejects.toThrow('sem sessão');

    expect(mockUpsert).not.toHaveBeenCalled();
  });

  it('propaga o erro do upsert', async () => {
    mockGetUser.mockResolvedValueOnce({ data: { user: { id: 'user-1' } }, error: null });
    mockUpsert.mockResolvedValueOnce({ error: new Error('upsert falhou') });

    await expect(
      persistSession({ id: 'session-1', activityType: 'corrida', metrics: METRICAS }),
    ).rejects.toThrow('upsert falhou');
  });
});

describe('upsertLiveSessionState', () => {
  beforeEach(() => {
    mockGetUser.mockReset();
    mockUpsert.mockReset();
    mockFrom.mockReset();
    mockFrom.mockImplementation(() => ({ upsert: mockUpsert }));
  });

  it('faz upsert em `sessions` com id/athlete_id/activity_type/state, sem timestamps de encerramento', async () => {
    mockGetUser.mockResolvedValueOnce({ data: { user: { id: 'user-1' } }, error: null });
    mockUpsert.mockResolvedValueOnce({ error: null });

    await upsertLiveSessionState({ id: 'session-1', activityType: 'corrida', status: 'ativa' });

    expect(mockFrom).toHaveBeenCalledWith('sessions');
    expect(mockUpsert).toHaveBeenCalledWith({
      id: 'session-1',
      athlete_id: 'user-1',
      activity_type: 'corrida',
      state: 'ativa',
    });
  });

  it('lança um erro claro se não houver usuário autenticado', async () => {
    mockGetUser.mockResolvedValueOnce({ data: { user: null }, error: null });

    await expect(
      upsertLiveSessionState({ id: 'session-1', activityType: 'corrida', status: 'ativa' }),
    ).rejects.toThrow(/autenticado/i);

    expect(mockUpsert).not.toHaveBeenCalled();
  });

  it('propaga o erro de auth.getUser()', async () => {
    mockGetUser.mockResolvedValueOnce({ data: { user: null }, error: new Error('sem sessão') });

    await expect(
      upsertLiveSessionState({ id: 'session-1', activityType: 'corrida', status: 'ativa' }),
    ).rejects.toThrow('sem sessão');

    expect(mockUpsert).not.toHaveBeenCalled();
  });

  it('propaga o erro do upsert', async () => {
    mockGetUser.mockResolvedValueOnce({ data: { user: { id: 'user-1' } }, error: null });
    mockUpsert.mockResolvedValueOnce({ error: new Error('upsert falhou') });

    await expect(
      upsertLiveSessionState({ id: 'session-1', activityType: 'corrida', status: 'ativa' }),
    ).rejects.toThrow('upsert falhou');
  });
});
