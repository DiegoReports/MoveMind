// Testes do hook que junta o reducer (state-machine.ts) com o serviço de métricas
// (metrics-service.ts) — plan §7 ("features/session/ guarda máquina de estados, hooks,
// métricas"). `metrics-service` é mockado por inteiro: a integração real dele já tem
// cobertura própria em metrics-service.test.ts; aqui o que importa é o WIRING do hook.
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, renderHook, waitFor } from '@testing-library/react-native';

import type { SessionMetrics } from '@/features/session/metrics-calculator';
import type {
  MetricsServiceHandle,
  StartMetricsServiceOptions,
} from '@/features/session/metrics-service';

import { useLiveSession } from '@/features/session/use-live-session';

const mockStartMetricsService =
  jest.fn<(options: StartMetricsServiceOptions) => Promise<MetricsServiceHandle>>();

jest.mock('@/features/session/metrics-service', () => ({
  startMetricsService: (options: StartMetricsServiceOptions) => mockStartMetricsService(options),
}));

function metricsHandle(stop: () => void = jest.fn()): MetricsServiceHandle {
  return { stop };
}

describe('useLiveSession', () => {
  beforeEach(() => {
    // Sem isso, `mock.calls`/`mockResolvedValueOnce` de um teste vazam pro próximo — cada
    // teste precisa da SUA própria chamada em `mock.calls[0]`, não a de um teste anterior.
    mockStartMetricsService.mockReset();
  });

  it('ao montar, inicia a sessão (iniciando → ativa)', async () => {
    mockStartMetricsService.mockResolvedValueOnce(metricsHandle());

    const { result } = await renderHook(() => useLiveSession());

    expect(result.current.state.status).toBe('ativa');
  });

  it('metrics começa zerado e metricsError começa nulo', async () => {
    mockStartMetricsService.mockResolvedValueOnce(metricsHandle());

    const { result } = await renderHook(() => useLiveSession());

    expect(result.current.metrics).toEqual({
      distanceMeters: 0,
      durationSeconds: 0,
      paceSecondsPerKm: null,
    });
    expect(result.current.metricsError).toBeNull();
  });

  it('getSessionStatus repassado ao serviço reflete o status ATUAL, não o de quando montou', async () => {
    mockStartMetricsService.mockResolvedValueOnce(metricsHandle());

    const { result } = await renderHook(() => useLiveSession());
    const options = mockStartMetricsService.mock.calls[0]?.[0];
    expect(options).toBeDefined();
    expect(options?.getSessionStatus()).toBe('ativa');

    await act(async () => {
      result.current.pausar();
    });

    // Mesma função `getSessionStatus` capturada na chamada inicial — precisa refletir o
    // status novo, não o "ativa" de quando o serviço foi iniciado (closure velha seria bug).
    expect(options?.getSessionStatus()).toBe('pausada');
  });

  it('onMetricsUpdate repassado ao serviço atualiza `metrics`', async () => {
    mockStartMetricsService.mockResolvedValueOnce(metricsHandle());

    const { result } = await renderHook(() => useLiveSession());
    const options = mockStartMetricsService.mock.calls[0]?.[0];

    const novasMetricas: SessionMetrics = {
      distanceMeters: 250,
      durationSeconds: 120,
      paceSecondsPerKm: 480,
    };

    await act(async () => {
      options?.onMetricsUpdate(novasMetricas);
    });

    expect(result.current.metrics).toEqual(novasMetricas);
  });

  it('pausar/retomar/travar/destravar despacham as ações certas', async () => {
    mockStartMetricsService.mockResolvedValueOnce(metricsHandle());

    const { result } = await renderHook(() => useLiveSession());
    expect(result.current.state.status).toBe('ativa');

    await act(async () => {
      result.current.pausar();
    });
    expect(result.current.state.status).toBe('pausada');

    await act(async () => {
      result.current.retomar();
    });
    expect(result.current.state.status).toBe('ativa');

    await act(async () => {
      result.current.travar();
    });
    expect(result.current.state.status).toBe('travada');

    await act(async () => {
      result.current.destravar();
    });
    expect(result.current.state.status).toBe('ativa');
  });

  it('se startMetricsService rejeitar, expõe metricsError sem derrubar a sessão', async () => {
    mockStartMetricsService.mockRejectedValueOnce(new Error('Permissão de localização negada'));

    const { result } = await renderHook(() => useLiveSession());

    await waitFor(() => {
      expect(result.current.metricsError).toBe('Permissão de localização negada');
    });

    // A sessão em si (reducer) continua funcionando normalmente mesmo sem métricas de GPS.
    expect(result.current.state.status).toBe('ativa');
    await act(async () => {
      result.current.pausar();
    });
    expect(result.current.state.status).toBe('pausada');
  });

  it('no unmount, chama stop() do serviço de métricas se ele já tinha iniciado', async () => {
    const stop = jest.fn();
    mockStartMetricsService.mockResolvedValueOnce(metricsHandle(stop));

    const { result, unmount } = await renderHook(() => useLiveSession());
    await waitFor(() => expect(result.current.metricsError).toBeNull());

    await unmount();

    expect(stop).toHaveBeenCalledTimes(1);
  });

  it('se desmontar antes do serviço resolver, chama stop() assim que ele resolver (não vaza)', async () => {
    const stop = jest.fn();
    let resolveStart: ((handle: MetricsServiceHandle) => void) | undefined;
    mockStartMetricsService.mockImplementationOnce(
      () =>
        new Promise<MetricsServiceHandle>((resolve) => {
          resolveStart = resolve;
        }),
    );

    const { unmount } = await renderHook(() => useLiveSession());
    await unmount();

    expect(resolveStart).toBeDefined();
    await act(async () => {
      resolveStart?.(metricsHandle(stop));
    });

    await waitFor(() => expect(stop).toHaveBeenCalledTimes(1));
  });
});
