// Hook que junta a máquina de estados (state-machine.ts) com o serviço de métricas
// (metrics-service.ts) — plan §7 ("features/session/ guarda máquina de estados, hooks,
// métricas"). Nenhuma UI aqui: quem consome isso (T020) só chama as ações e lê `state`/`metrics`.
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';

import type { SessionMetrics } from '@/features/session/metrics-calculator';
import { startMetricsService, type MetricsServiceHandle } from '@/features/session/metrics-service';
import {
  createInitialSessionState,
  sessionReducer,
  type SessionState,
} from '@/features/session/state-machine';

const METRICAS_INICIAIS: SessionMetrics = {
  distanceMeters: 0,
  durationSeconds: 0,
  paceSecondsPerKm: null,
};

export interface UseLiveSessionResult {
  readonly state: SessionState;
  readonly metrics: SessionMetrics;
  /** Erro do serviço de métricas (ex.: permissão de localização negada) — best-effort: a
   * sessão em si continua funcionando pelo reducer mesmo sem métricas de GPS. */
  readonly metricsError: string | null;
  readonly iniciar: () => void;
  readonly pausar: () => void;
  readonly retomar: () => void;
  readonly travar: () => void;
  readonly destravar: () => void;
}

export function useLiveSession(): UseLiveSessionResult {
  const [state, dispatch] = useReducer(sessionReducer, undefined, createInitialSessionState);
  const [metrics, setMetrics] = useState<SessionMetrics>(METRICAS_INICIAIS);
  const [metricsError, setMetricsError] = useState<string | null>(null);

  // O callback de localização é assíncrono e roda várias vezes ao longo da vida do
  // componente; sem essa ref, `getSessionStatus` ficaria preso no status do primeiro render.
  // Atualizada em efeito (não durante o render) — mutar ref no corpo do render não é seguro.
  const statusRef = useRef(state.status);
  useEffect(() => {
    statusRef.current = state.status;
  }, [state.status]);

  useEffect(() => {
    dispatch({ type: 'INICIAR' });

    let handle: MetricsServiceHandle | null = null;
    let desmontado = false;

    startMetricsService({
      getSessionStatus: () => statusRef.current,
      onMetricsUpdate: (novasMetricas) => {
        if (!desmontado) setMetrics(novasMetricas);
      },
    })
      .then((servicoIniciado) => {
        if (desmontado) {
          servicoIniciado.stop();
          return;
        }
        handle = servicoIniciado;
      })
      .catch((erro: unknown) => {
        if (!desmontado) {
          setMetricsError(erro instanceof Error ? erro.message : String(erro));
        }
      });

    return () => {
      desmontado = true;
      handle?.stop();
    };
  }, []);

  const iniciar = useCallback(() => dispatch({ type: 'INICIAR' }), []);
  const pausar = useCallback(() => dispatch({ type: 'PAUSAR' }), []);
  const retomar = useCallback(() => dispatch({ type: 'RETOMAR' }), []);
  const travar = useCallback(() => dispatch({ type: 'TRAVAR' }), []);
  const destravar = useCallback(() => dispatch({ type: 'DESTRAVAR_HOLD_COMPLETO' }), []);

  return { state, metrics, metricsError, iniciar, pausar, retomar, travar, destravar };
}
