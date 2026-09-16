// T025 — persistência da sessão em `sessions` ao encerrar (plan §4). Só escreve os DADOS FINAIS
// (métricas/timestamps) uma vez, no fim; durante a sessão, tudo vive em memória (reducer +
// metrics-service) — não há streaming de métricas intermediárias pro banco. Mesmo padrão de
// `src/lib/supabase/auth.ts`: `{ data, error } → if (error) throw`.
//
// T044 — achado crítico: `sessions` também precisa de uma linha VIVA durante o treino, não só
// ao encerrar. A migração `20260915153000_realtime_authorization_session_channel.sql` (Realtime
// Authorization em `realtime.messages`) e a RLS mais antiga
// `incentives_insert_active_session_between_friends` exigem que já exista uma linha em
// `public.sessions` com `id` (e, para incentivos, `state = 'ativa'`) ANTES de qualquer
// broadcast de `metrics`/`state` ou insert de incentivo passar. Como `persistSession` só roda
// ao encerrar, nada disso funcionava contra o Supabase real. `upsertLiveSessionState` (chamada
// por `use-live-session.ts` a cada mudança de status) resolve isso — e por isso `persistSession`
// virou `.upsert(...)` (era `.insert(...)`): a linha pode já existir quando a sessão encerra.
import { supabase } from '@/lib/supabase';
import type { SessionMetrics } from './metrics-calculator';
import type { SessionStatus } from './state-machine';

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

  const { error } = await supabase.from('sessions').upsert({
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

export interface UpsertLiveSessionInput {
  readonly id: string;
  readonly activityType: string;
  readonly status: Exclude<SessionStatus, 'encerrada'>;
}

/**
 * Mantém `sessions.state` "vivo" durante o treino (T044) — chamada a cada mudança de status
 * (ver `use-live-session.ts`), best-effort. Sem isso, a linha de `sessions` só existiria depois
 * que `persistSession` roda ao encerrar, e as RLS de Realtime Authorization/incentivos
 * rejeitariam tudo que acontece antes disso (ver comentário no topo do arquivo).
 */
export async function upsertLiveSessionState({
  id,
  activityType,
  status,
}: UpsertLiveSessionInput): Promise<void> {
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError) throw userError;
  if (!userData.user) {
    throw new Error('Sem usuário autenticado — não é possível persistir a sessão (T013).');
  }

  const { error } = await supabase.from('sessions').upsert({
    id,
    athlete_id: userData.user.id,
    activity_type: activityType,
    state: status,
  });
  if (error) throw error;
}
