// T025 — persistência da sessão em `sessions` ao encerrar (plan §4). Só escreve uma vez, no
// fim: durante a sessão tudo vive em memória (reducer + metrics-service); não há streaming de
// estado intermediário pro banco. Mesmo padrão de `src/lib/supabase/auth.ts`:
// `{ data, error } → if (error) throw`.
import { supabase } from '@/lib/supabase';
import type { SessionMetrics } from './metrics-calculator';

export interface PersistSessionInput {
  readonly id: string;
  readonly activityType: string;
  readonly metrics: SessionMetrics;
}

export async function persistSession({
  id,
  activityType,
  metrics,
}: PersistSessionInput): Promise<void> {
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError) throw userError;
  if (!userData.user) {
    throw new Error('Sem usuário autenticado — não é possível persistir a sessão (T013).');
  }

  const endedAt = new Date();
  // `started_at` derivado da duração acumulada — não há timestamp de início capturado em
  // lugar nenhum hoje (T017/T019 só contam segundos, não guardam relógio de parede).
  const startedAt = new Date(endedAt.getTime() - metrics.durationSeconds * 1000);

  const { error } = await supabase.from('sessions').insert({
    id,
    athlete_id: userData.user.id,
    activity_type: activityType,
    state: 'encerrada',
    started_at: startedAt.toISOString(),
    ended_at: endedAt.toISOString(),
    distance_meters: metrics.distanceMeters,
    duration_seconds: Math.round(metrics.durationSeconds),
    pace_seconds_per_km: metrics.paceSecondsPerKm,
  });
  if (error) throw error;
}
