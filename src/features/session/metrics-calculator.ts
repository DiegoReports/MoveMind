// T019 (núcleo puro) — cálculo de métricas da sessão (plan §5/§10.3, spec RNF-04).
// Sem side effects, sem `expo-location` aqui — quem alimenta este módulo com amostras reais é
// `metrics-service.ts`. Local-first: o buffer nunca descarta uma amostra recebida (o treino
// nunca se perde), mesmo que ela não conte para distância/duração (ex.: sessão pausada).
import type { SessionStatus } from '@/features/session/state-machine';

export interface LocationSample {
  readonly latitude: number;
  readonly longitude: number;
  readonly timestampMs: number;
}

export interface MetricsSample {
  readonly location: LocationSample;
  readonly sessionStatus: SessionStatus;
}

export interface SessionMetrics {
  readonly distanceMeters: number;
  readonly durationSeconds: number;
  /** `null` quando ainda não há distância percorrida (evita dividir por zero / Infinity). */
  readonly paceSecondsPerKm: number | null;
}

export interface MetricsBuffer {
  /** Histórico bruto completo, na ordem de chegada — nunca é descartado. */
  readonly samples: readonly MetricsSample[];
  readonly distanceMeters: number;
  readonly durationSeconds: number;
  /** Último ponto "ativa" usado como referência para o próximo cálculo de trecho. */
  readonly lastAccumulatingSample: MetricsSample | null;
}

/**
 * Acima deste intervalo entre duas amostras "ativa", tratamos como um buraco no fluxo
 * (app em segundo plano, GPS sem sinal, etc.) em vez de uma amostra normal — ver `addSample`.
 * 10s é generoso frente ao intervalo comum de amostragem de GPS (poucos segundos) e ainda
 * assim bem menor que os limiares de auto-trava (30s) ou pausa longa (10min) do plan §2/§5.
 */
export const GAP_THRESHOLD_MS = 10_000;

/**
 * Abaixo desta distância acumulada, o ritmo fica `null` em vez de calculado (bug de campo:
 * duas leituras de GPS bem próximas em tempo, antes do GPS "assentar" no início da sessão,
 * podem ter um jitter Haversine de poucos milímetros/centímetros — positivo, mas ínfimo. Sem
 * este piso, isso passa pelo guard de "distância > 0" e gera uma divisão quase por zero
 * (observado em campo como um ritmo de "157997:33 /km"). 10m é conservador o bastante pra não
 * atrasar a exibição do ritmo real por muito tempo numa corrida/caminhada normal.
 */
export const MIN_DISTANCE_METERS_FOR_PACE = 10;

const EARTH_RADIUS_METERS = 6_371_000;

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/** Distância em metros entre dois pontos por Haversine (fórmula própria — ver constitution §5). */
export function haversineDistanceMeters(a: LocationSample, b: LocationSample): number {
  const deltaLat = toRadians(b.latitude - a.latitude);
  const deltaLon = toRadians(b.longitude - a.longitude);
  const lat1 = toRadians(a.latitude);
  const lat2 = toRadians(b.latitude);

  const h =
    Math.sin(deltaLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));

  return EARTH_RADIUS_METERS * c;
}

/**
 * Só "ativa" conta pra métrica. Decisão deliberada e mínima para T018/T019: uma sessão
 * "pausada" (manual ou auto-pausa) congela tempo/distância, como pede a task. Os demais
 * estados (iniciando/travada/encerrando/encerrada) também não acumulam aqui — se "travada"
 * deveria continuar contando o treino (a trava é só anti-toque-acidental, não uma pausa) é
 * uma decisão de produto para revisitar em T022, fora do escopo desta tarefa.
 */
function isAccumulatingStatus(status: SessionStatus): boolean {
  return status === 'ativa';
}

export function createMetricsBuffer(): MetricsBuffer {
  return {
    samples: [],
    distanceMeters: 0,
    durationSeconds: 0,
    lastAccumulatingSample: null,
  };
}

export function addSample(buffer: MetricsBuffer, sample: MetricsSample): MetricsBuffer {
  const samples = [...buffer.samples, sample];

  if (!isAccumulatingStatus(sample.sessionStatus)) {
    // Zera a referência: ao retomar, o próximo ponto "ativa" vira o novo início do trecho,
    // sem contar o tempo parado nem somar um salto do ponto anterior à pausa até a retomada.
    return { ...buffer, samples, lastAccumulatingSample: null };
  }

  const previous = buffer.lastAccumulatingSample;
  if (previous === null) {
    return { ...buffer, samples, lastAccumulatingSample: sample };
  }

  const dtMs = sample.location.timestampMs - previous.location.timestampMs;
  if (dtMs <= 0) {
    // Amostra fora de ordem ou duplicada: no-op seguro pra distância/duração, só reancora.
    return { ...buffer, samples, lastAccumulatingSample: sample };
  }

  const isGap = dtMs > GAP_THRESHOLD_MS;
  const distanceMeters = isGap
    ? buffer.distanceMeters // reconciliação: descarta o salto de distância do trecho instável...
    : buffer.distanceMeters + haversineDistanceMeters(previous.location, sample.location);

  return {
    samples,
    distanceMeters,
    durationSeconds: buffer.durationSeconds + dtMs / 1000, // ...mas o relógio do treino não para
    lastAccumulatingSample: sample,
  };
}

export function getMetrics(buffer: MetricsBuffer): SessionMetrics {
  const { distanceMeters, durationSeconds } = buffer;
  const paceSecondsPerKm =
    distanceMeters >= MIN_DISTANCE_METERS_FOR_PACE
      ? durationSeconds / (distanceMeters / 1000)
      : null;
  return { distanceMeters, durationSeconds, paceSecondsPerKm };
}

/** Conveniência para calcular tudo de uma vez a partir de uma lista completa de amostras. */
export function calculateSessionMetrics(samples: readonly MetricsSample[]): SessionMetrics {
  return getMetrics(samples.reduce(addSample, createMetricsBuffer()));
}
