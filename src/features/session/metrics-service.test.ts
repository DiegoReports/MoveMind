// Testes leves de "wiring" do wrapper de integração (não é o foco do T018 — a cobertura de
// cálculo mora em metrics-calculator.test.ts). `expo-location` é mockado: não há módulo nativo
// disponível fora de um app rodando de verdade.
import { describe, expect, it, jest } from '@jest/globals';

// Import depois do mock, seguindo o padrão do jest.mock (hoisted) + import dinâmico.
import { startMetricsService } from '@/features/session/metrics-service';

const mockRequestForegroundPermissionsAsync = jest.fn<() => Promise<{ status: string }>>();
const mockWatchPositionAsync =
  jest.fn<
    (options: unknown, callback: (location: unknown) => void) => Promise<{ remove: () => void }>
  >();
const mockRemove = jest.fn<() => void>();

jest.mock('expo-location', () => ({
  requestForegroundPermissionsAsync: () => mockRequestForegroundPermissionsAsync(),
  watchPositionAsync: (options: unknown, callback: (location: unknown) => void) =>
    mockWatchPositionAsync(options, callback),
  PermissionStatus: { GRANTED: 'granted', DENIED: 'denied', UNDETERMINED: 'undetermined' },
  Accuracy: { BestForNavigation: 6 },
}));

describe('startMetricsService (wiring com expo-location)', () => {
  it('lança um erro claro quando a permissão de localização é negada', async () => {
    mockRequestForegroundPermissionsAsync.mockResolvedValueOnce({ status: 'denied' });

    await expect(
      startMetricsService({ getSessionStatus: () => 'ativa', onMetricsUpdate: jest.fn() }),
    ).rejects.toThrow(/permiss/i);

    expect(mockWatchPositionAsync).not.toHaveBeenCalled();
  });

  it('assina a localização e repassa cada amostra pro buffer, chamando onMetricsUpdate', async () => {
    mockRequestForegroundPermissionsAsync.mockResolvedValueOnce({ status: 'granted' });
    let callback: ((location: unknown) => void) | undefined;
    mockWatchPositionAsync.mockImplementationOnce(
      (_options: unknown, cb: (location: unknown) => void) => {
        callback = cb;
        return Promise.resolve({ remove: mockRemove });
      },
    );

    const onMetricsUpdate = jest.fn();
    const handle = await startMetricsService({
      getSessionStatus: () => 'ativa',
      onMetricsUpdate,
    });

    expect(callback).toBeDefined();
    callback?.({
      coords: { latitude: 1, longitude: 2 },
      timestamp: 1000,
    });

    expect(onMetricsUpdate).toHaveBeenCalledWith({
      distanceMeters: 0,
      durationSeconds: 0,
      paceSecondsPerKm: null,
    });

    handle.stop();
    expect(mockRemove).toHaveBeenCalledTimes(1);
  });
});
