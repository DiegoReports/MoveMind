// T019 (integração) — wrapper fino sobre `expo-location` que alimenta o núcleo puro de
// `metrics-calculator.ts` com amostras reais de GPS. Sem lógica de cálculo aqui (isso é T018);
// este arquivo só liga o sensor ao buffer local. Local-first: mesmo sem rede, o buffer segue
// acumulando (plan §5 — "o treino nunca se perde").
import * as Location from 'expo-location';

import {
  addSample,
  createMetricsBuffer,
  getMetrics,
  type SessionMetrics,
} from '@/features/session/metrics-calculator';
import type { SessionStatus } from '@/features/session/state-machine';

export interface MetricsServiceHandle {
  /** Remove a assinatura de localização; chamar ao pausar/encerrar a coleta. */
  readonly stop: () => void;
}

export interface StartMetricsServiceOptions {
  /** Status atual da sessão no momento de cada amostra (vem da máquina de estados). */
  readonly getSessionStatus: () => SessionStatus;
  /** Chamado a cada amostra processada, com as métricas acumuladas até aqui. */
  readonly onMetricsUpdate: (metrics: SessionMetrics) => void;
  /** Intervalo mínimo entre amostras do GPS, em ms (padrão: 2000). */
  readonly timeIntervalMs?: number;
  /** Distância mínima em metros entre amostras (padrão: 5). */
  readonly distanceIntervalMeters?: number;
  readonly accuracy?: Location.Accuracy;
}

/**
 * Pede permissão de localização em primeiro plano e começa a observar a posição do atleta,
 * alimentando o buffer local de métricas a cada amostra. Localização só roda durante a sessão
 * (constitution §8.7) — quem chama `stop()` é dono do ciclo de vida (ex.: ao pausar/encerrar).
 */
export async function startMetricsService(
  options: StartMetricsServiceOptions,
): Promise<MetricsServiceHandle> {
  const permission = await Location.requestForegroundPermissionsAsync();
  if (permission.status !== Location.PermissionStatus.GRANTED) {
    throw new Error(
      'Permissão de localização negada — necessária para medir tempo/distância/ritmo da sessão.',
    );
  }

  let buffer = createMetricsBuffer();

  const subscription = await Location.watchPositionAsync(
    {
      accuracy: options.accuracy ?? Location.Accuracy.BestForNavigation,
      timeInterval: options.timeIntervalMs ?? 2000,
      distanceInterval: options.distanceIntervalMeters ?? 5,
    },
    (location) => {
      buffer = addSample(buffer, {
        location: {
          latitude: location.coords.latitude,
          longitude: location.coords.longitude,
          timestampMs: location.timestamp,
        },
        sessionStatus: options.getSessionStatus(),
      });
      options.onMetricsUpdate(getMetrics(buffer));
    },
  );

  return {
    stop: () => subscription.remove(),
  };
}
