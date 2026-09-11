// Testes leves de "wiring" do wrapper de integração (não é o foco do T018 — a cobertura de
// cálculo mora em metrics-calculator.test.ts). `expo-location` é mockado: não há módulo nativo
// disponível fora de um app rodando de verdade.
import { describe, expect, it, jest } from '@jest/globals';

// Import depois do mock, seguindo o padrão do jest.mock (hoisted) + import dinâmico.
import { DEFAULT_STOPPED_SPEED_MPS, startMetricsService } from '@/features/session/metrics-service';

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

  describe('onStillnessChange (T023 — sinal de "parado" pra auto-pausa)', () => {
    async function montarComCallback() {
      mockRequestForegroundPermissionsAsync.mockResolvedValueOnce({ status: 'granted' });
      let callback: ((location: unknown) => void) | undefined;
      mockWatchPositionAsync.mockImplementationOnce(
        (_options: unknown, cb: (location: unknown) => void) => {
          callback = cb;
          return Promise.resolve({ remove: mockRemove });
        },
      );

      const onStillnessChange = jest.fn<(isStopped: boolean) => void>();
      await startMetricsService({
        getSessionStatus: () => 'ativa',
        onMetricsUpdate: jest.fn(),
        onStillnessChange,
      });

      expect(callback).toBeDefined();
      return { callback: callback!, onStillnessChange };
    }

    it('velocidade abaixo do limiar (DEFAULT_STOPPED_SPEED_MPS) reporta "parado"', async () => {
      const { callback, onStillnessChange } = await montarComCallback();

      callback({
        coords: { latitude: 1, longitude: 2, speed: DEFAULT_STOPPED_SPEED_MPS - 0.1 },
        timestamp: 1000,
      });

      expect(onStillnessChange).toHaveBeenCalledWith(true);
    });

    it('velocidade no limiar ou acima reporta "em movimento"', async () => {
      const { callback, onStillnessChange } = await montarComCallback();

      callback({
        coords: { latitude: 1, longitude: 2, speed: DEFAULT_STOPPED_SPEED_MPS + 1 },
        timestamp: 1000,
      });

      expect(onStillnessChange).toHaveBeenCalledWith(false);
    });

    it('sem leitura de velocidade do GPS (speed null), trata como "parado" (conservador)', async () => {
      const { callback, onStillnessChange } = await montarComCallback();

      callback({
        coords: { latitude: 1, longitude: 2, speed: null },
        timestamp: 1000,
      });

      expect(onStillnessChange).toHaveBeenCalledWith(true);
    });

    it('onStillnessChange é opcional — sem ele, uma amostra não lança erro', async () => {
      mockRequestForegroundPermissionsAsync.mockResolvedValueOnce({ status: 'granted' });
      let callback: ((location: unknown) => void) | undefined;
      mockWatchPositionAsync.mockImplementationOnce(
        (_options: unknown, cb: (location: unknown) => void) => {
          callback = cb;
          return Promise.resolve({ remove: mockRemove });
        },
      );

      await startMetricsService({ getSessionStatus: () => 'ativa', onMetricsUpdate: jest.fn() });

      expect(() => {
        callback?.({ coords: { latitude: 1, longitude: 2, speed: 0 }, timestamp: 1000 });
      }).not.toThrow();
    });
  });
});
