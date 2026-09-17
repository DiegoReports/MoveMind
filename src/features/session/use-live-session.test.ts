// Testes do hook que junta o reducer (state-machine.ts) com o serviço de métricas
// (metrics-service.ts) — plan §7 ("features/session/ guarda máquina de estados, hooks,
// métricas"). `metrics-service` é mockado por inteiro: a integração real dele já tem
// cobertura própria em metrics-service.test.ts; aqui o que importa é o WIRING do hook.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, renderHook, waitFor } from '@testing-library/react-native';

import type { SessionMetrics } from '@/features/session/metrics-calculator';
import type {
  MetricsServiceHandle,
  StartMetricsServiceOptions,
} from '@/features/session/metrics-service';
import type {
  PersistSessionInput,
  UpsertLiveSessionInput,
} from '@/features/session/session-service';
import type {
  PresenceBroadcastHandle,
  PresencePayload,
} from '@/features/presence/presence-service';
import type {
  SessionBroadcastHandle,
  StartSessionBroadcastEvents,
} from '@/features/session/session-broadcast-service';

import {
  DEFAULT_AUTO_PAUSA_TIMEOUT_MS,
  DEFAULT_AUTO_PAUSA_WARMUP_MS,
  DEFAULT_AUTO_TRAVA_TIMEOUT_MS,
  DEFAULT_PAUSA_LONGA_LEMBRETE_MS,
  useLiveSession,
} from '@/features/session/use-live-session';

const mockStartMetricsService =
  jest.fn<(options: StartMetricsServiceOptions) => Promise<MetricsServiceHandle>>();

jest.mock('@/features/session/metrics-service', () => ({
  startMetricsService: (options: StartMetricsServiceOptions) => mockStartMetricsService(options),
}));

const mockPersistSession = jest.fn<(input: PersistSessionInput) => Promise<void>>();
const mockUpsertLiveSessionState = jest.fn<(input: UpsertLiveSessionInput) => Promise<void>>();

jest.mock('@/features/session/session-service', () => ({
  persistSession: (input: PersistSessionInput) => mockPersistSession(input),
  upsertLiveSessionState: (input: UpsertLiveSessionInput) => mockUpsertLiveSessionState(input),
}));

const mockStartPresenceBroadcast =
  jest.fn<(payload: PresencePayload) => Promise<PresenceBroadcastHandle>>();

jest.mock('@/features/presence/presence-service', () => ({
  startPresenceBroadcast: (payload: PresencePayload) => mockStartPresenceBroadcast(payload),
}));

const mockStartSessionBroadcast =
  jest.fn<
    (sessionId: string, events?: StartSessionBroadcastEvents) => Promise<SessionBroadcastHandle>
  >();

jest.mock('@/features/session/session-broadcast-service', () => ({
  startSessionBroadcast: (sessionId: string, events?: StartSessionBroadcastEvents) =>
    mockStartSessionBroadcast(sessionId, events),
}));

/** T038 + defesa em profundidade pós-revisão de segurança: `onIncentive` só enfileira um
 * payload cujo `recipientId` bate com o usuário autenticado — por isso os testes de recepção
 * de incentivos abaixo usam `recipientId: 'athlete-1'`, o mesmo id resolvido aqui. */
const mockGetUser =
  jest.fn<() => Promise<{ data: { user: { id: string } | null }; error: Error | null }>>();

jest.mock('@/lib/supabase', () => ({
  supabase: { auth: { getUser: () => mockGetUser() } },
}));

function metricsHandle(stop: () => void = jest.fn()): MetricsServiceHandle {
  return { stop };
}

function presenceHandle(
  stop: () => Promise<void> = jest.fn<() => Promise<void>>(),
): PresenceBroadcastHandle {
  return { stop };
}

function sessionBroadcastHandle(
  overrides: Partial<SessionBroadcastHandle> = {},
): SessionBroadcastHandle {
  return {
    sendMetrics: jest.fn(),
    sendState: jest.fn(),
    stop: jest.fn<() => Promise<void>>().mockResolvedValue(undefined),
    ...overrides,
  };
}

describe('useLiveSession', () => {
  beforeEach(() => {
    // Sem isso, `mock.calls`/`mockResolvedValueOnce` de um teste vazam pro próximo — cada
    // teste precisa da SUA própria chamada em `mock.calls[0]`, não a de um teste anterior.
    mockStartMetricsService.mockReset();
    mockPersistSession.mockReset();
    mockPersistSession.mockResolvedValue(undefined);
    mockUpsertLiveSessionState.mockReset();
    mockUpsertLiveSessionState.mockResolvedValue(undefined);
    mockStartPresenceBroadcast.mockReset();
    mockStartPresenceBroadcast.mockResolvedValue(presenceHandle());
    mockStartSessionBroadcast.mockReset();
    mockStartSessionBroadcast.mockResolvedValue(sessionBroadcastHandle());
    mockGetUser.mockReset();
    mockGetUser.mockResolvedValue({ data: { user: { id: 'athlete-1' } }, error: null });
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

  it('iniciarEncerramento/cancelarEncerramento despacham as ações certas (soltar antes cancela)', async () => {
    mockStartMetricsService.mockResolvedValueOnce(metricsHandle());

    const { result } = await renderHook(() => useLiveSession());
    expect(result.current.state.status).toBe('ativa');

    await act(async () => {
      result.current.iniciarEncerramento();
    });
    expect(result.current.state.status).toBe('encerrando');

    await act(async () => {
      result.current.cancelarEncerramento();
    });
    expect(result.current.state.status).toBe('ativa');
  });

  it('completarEncerramento despacha a ação certa (hold completo termina a sessão)', async () => {
    mockStartMetricsService.mockResolvedValueOnce(metricsHandle());

    const { result } = await renderHook(() => useLiveSession());

    await act(async () => {
      result.current.iniciarEncerramento();
    });
    expect(result.current.state.status).toBe('encerrando');

    await act(async () => {
      result.current.completarEncerramento();
    });
    expect(result.current.state.status).toBe('encerrada');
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

  describe('auto-trava por inatividade (T022)', () => {
    // Timers falsos só afetam setTimeout/setInterval, não a fila de microtasks de Promise —
    // por isso `mockStartMetricsService` (que resolve via Promise) continua funcionando
    // normalmente mesmo com fake timers ativos neste describe.
    beforeEach(() => {
      jest.useFakeTimers();
    });

    afterEach(() => {
      // Sem isto, um timer ainda pendente de um teste anterior (ex.: componente que não foi
      // desmontado explicitamente) fica "adormecido" no relógio falso e pode disparar durante
      // o `advanceTimersByTime` de um teste seguinte, em outro `describe`.
      jest.clearAllTimers();
      jest.useRealTimers();
    });

    it('trava automaticamente após 30s (default) sem nenhuma interação', async () => {
      mockStartMetricsService.mockResolvedValueOnce(metricsHandle());

      const { result } = await renderHook(() => useLiveSession());
      expect(result.current.state.status).toBe('ativa');

      await act(async () => {
        jest.advanceTimersByTime(DEFAULT_AUTO_TRAVA_TIMEOUT_MS);
      });

      expect(result.current.state.status).toBe('travada');
    });

    it('registrarInteracao reinicia a contagem de inatividade', async () => {
      mockStartMetricsService.mockResolvedValueOnce(metricsHandle());

      const { result } = await renderHook(() => useLiveSession());

      await act(async () => {
        jest.advanceTimersByTime(DEFAULT_AUTO_TRAVA_TIMEOUT_MS - 5000);
      });
      expect(result.current.state.status).toBe('ativa');

      await act(async () => {
        result.current.registrarInteracao();
      });

      // Sem o reset, já teria estourado os 30s originais neste ponto.
      await act(async () => {
        jest.advanceTimersByTime(DEFAULT_AUTO_TRAVA_TIMEOUT_MS - 5000);
      });
      expect(result.current.state.status).toBe('ativa');

      await act(async () => {
        jest.advanceTimersByTime(5000);
      });
      expect(result.current.state.status).toBe('travada');
    });

    it('não trava se o status já saiu de "ativa" antes do timeout', async () => {
      mockStartMetricsService.mockResolvedValueOnce(metricsHandle());

      const { result } = await renderHook(() => useLiveSession());

      await act(async () => {
        result.current.pausar();
      });
      expect(result.current.state.status).toBe('pausada');

      await act(async () => {
        jest.advanceTimersByTime(DEFAULT_AUTO_TRAVA_TIMEOUT_MS);
      });

      expect(result.current.state.status).toBe('pausada');
    });

    it('reinicia a contagem automaticamente ao voltar para "ativa" via destravar', async () => {
      mockStartMetricsService.mockResolvedValueOnce(metricsHandle());

      const { result } = await renderHook(() => useLiveSession());

      await act(async () => {
        jest.advanceTimersByTime(DEFAULT_AUTO_TRAVA_TIMEOUT_MS);
      });
      expect(result.current.state.status).toBe('travada');

      await act(async () => {
        result.current.destravar();
      });
      expect(result.current.state.status).toBe('ativa');

      await act(async () => {
        jest.advanceTimersByTime(DEFAULT_AUTO_TRAVA_TIMEOUT_MS - 1000);
      });
      expect(result.current.state.status).toBe('ativa');

      await act(async () => {
        jest.advanceTimersByTime(1000);
      });
      expect(result.current.state.status).toBe('travada');
    });

    it('registrarInteracao fora de "ativa" é no-op seguro', async () => {
      mockStartMetricsService.mockResolvedValueOnce(metricsHandle());

      const { result } = await renderHook(() => useLiveSession());

      await act(async () => {
        result.current.pausar();
      });
      expect(result.current.state.status).toBe('pausada');

      await act(async () => {
        result.current.registrarInteracao();
      });

      await act(async () => {
        jest.advanceTimersByTime(DEFAULT_AUTO_TRAVA_TIMEOUT_MS * 2);
      });

      expect(result.current.state.status).toBe('pausada');
    });

    it('aceita autoTravaTimeoutMs customizado via objeto de opções (T024)', async () => {
      mockStartMetricsService.mockResolvedValueOnce(metricsHandle());

      const { result } = await renderHook(() => useLiveSession({ autoTravaTimeoutMs: 5000 }));
      expect(result.current.state.status).toBe('ativa');

      await act(async () => {
        jest.advanceTimersByTime(4999);
      });
      expect(result.current.state.status).toBe('ativa');

      await act(async () => {
        jest.advanceTimersByTime(1);
      });
      expect(result.current.state.status).toBe('travada');
    });

    it('no unmount, cancela o timer de auto-trava (não lança nem trava depois)', async () => {
      mockStartMetricsService.mockResolvedValueOnce(metricsHandle());

      const { result, unmount } = await renderHook(() => useLiveSession());
      expect(result.current.state.status).toBe('ativa');

      await unmount();

      // `await act(async ...)` (não `act` síncrono) — sem isso, uma microtask pendente da
      // promise do `metrics-service` mockado pode só resolver DEPOIS deste teste, vazando pro
      // próximo `describe` (fake timers/mocks compartilhados no arquivo).
      await act(async () => {
        jest.advanceTimersByTime(DEFAULT_AUTO_TRAVA_TIMEOUT_MS * 2);
      });
    });
  });

  describe('auto-pausa por movimento parado (T023)', () => {
    beforeEach(() => {
      jest.useFakeTimers();
    });

    afterEach(() => {
      // Sem isto, um timer ainda pendente de um teste anterior (ex.: componente que não foi
      // desmontado explicitamente) fica "adormecido" no relógio falso e pode disparar durante
      // o `advanceTimersByTime` de um teste seguinte, em outro `describe`.
      jest.clearAllTimers();
      jest.useRealTimers();
    });

    function stillnessCallback(): (isStopped: boolean) => void {
      const options = mockStartMetricsService.mock.calls[0]?.[0];
      const callback = options?.onStillnessChange;
      expect(callback).toBeDefined();
      return callback!;
    }

    it('parado por DEFAULT_AUTO_PAUSA_TIMEOUT_MS dispara auto-pausa (pauseOrigin "auto")', async () => {
      mockStartMetricsService.mockResolvedValueOnce(metricsHandle());

      const { result } = await renderHook(() => useLiveSession({ autoPausaWarmupMs: 0 }));
      const onStillnessChange = stillnessCallback();

      await act(async () => {
        onStillnessChange(true);
      });
      await act(async () => {
        jest.advanceTimersByTime(DEFAULT_AUTO_PAUSA_TIMEOUT_MS);
      });

      expect(result.current.state.status).toBe('pausada');
      expect(result.current.state.pauseOrigin).toBe('auto');
    });

    it('amostras repetidas de "parado" não reiniciam a contagem (só a borda de subida conta)', async () => {
      mockStartMetricsService.mockResolvedValueOnce(metricsHandle());

      const { result } = await renderHook(() => useLiveSession({ autoPausaWarmupMs: 0 }));
      const onStillnessChange = stillnessCallback();

      await act(async () => {
        onStillnessChange(true);
      });
      await act(async () => {
        jest.advanceTimersByTime(DEFAULT_AUTO_PAUSA_TIMEOUT_MS - 1000);
      });
      // Amostra repetida de "parado" (ex.: próxima leitura de GPS) não deve reiniciar o timer.
      await act(async () => {
        onStillnessChange(true);
      });
      await act(async () => {
        jest.advanceTimersByTime(1000);
      });

      expect(result.current.state.status).toBe('pausada');
    });

    it('voltar a se mover antes do timeout cancela a auto-pausa', async () => {
      mockStartMetricsService.mockResolvedValueOnce(metricsHandle());

      const { result } = await renderHook(() => useLiveSession({ autoPausaWarmupMs: 0 }));
      const onStillnessChange = stillnessCallback();

      await act(async () => {
        onStillnessChange(true);
      });
      await act(async () => {
        jest.advanceTimersByTime(DEFAULT_AUTO_PAUSA_TIMEOUT_MS - 1000);
      });
      await act(async () => {
        onStillnessChange(false);
      });
      await act(async () => {
        jest.advanceTimersByTime(DEFAULT_AUTO_PAUSA_TIMEOUT_MS);
      });

      expect(result.current.state.status).toBe('ativa');
    });

    it('sair de "ativa" antes do timeout não é revertido pela auto-pausa pendente', async () => {
      mockStartMetricsService.mockResolvedValueOnce(metricsHandle());

      const { result } = await renderHook(() => useLiveSession({ autoPausaWarmupMs: 0 }));
      const onStillnessChange = stillnessCallback();

      await act(async () => {
        onStillnessChange(true);
      });
      await act(async () => {
        result.current.travar();
      });
      expect(result.current.state.status).toBe('travada');

      await act(async () => {
        jest.advanceTimersByTime(DEFAULT_AUTO_PAUSA_TIMEOUT_MS);
      });

      expect(result.current.state.status).toBe('travada');
    });

    it('"parado" fora de "ativa" não agenda nada (no-op seguro)', async () => {
      mockStartMetricsService.mockResolvedValueOnce(metricsHandle());

      const { result } = await renderHook(() => useLiveSession({ autoPausaWarmupMs: 0 }));
      const onStillnessChange = stillnessCallback();

      await act(async () => {
        result.current.pausar();
      });
      await act(async () => {
        onStillnessChange(true);
      });
      await act(async () => {
        jest.advanceTimersByTime(DEFAULT_AUTO_PAUSA_TIMEOUT_MS * 2);
      });

      expect(result.current.state.status).toBe('pausada');
      expect(result.current.state.pauseOrigin).toBe('manual');
    });

    it('aceita autoPausaTimeoutMs customizado via objeto de opções (T024)', async () => {
      mockStartMetricsService.mockResolvedValueOnce(metricsHandle());

      const { result } = await renderHook(() =>
        useLiveSession({ autoPausaTimeoutMs: 1000, autoPausaWarmupMs: 0 }),
      );
      const onStillnessChange = stillnessCallback();

      await act(async () => {
        onStillnessChange(true);
      });
      await act(async () => {
        jest.advanceTimersByTime(1000);
      });

      expect(result.current.state.status).toBe('pausada');
      expect(result.current.state.pauseOrigin).toBe('auto');
    });
  });

  describe('janela de aquecimento da auto-pausa (autoPausaWarmupMs — bug de campo: GPS sem leitura de velocidade confiável nos primeiros segundos de uma sessão real dispara auto-pausa mesmo andando/correndo)', () => {
    beforeEach(() => {
      jest.useFakeTimers();
    });

    afterEach(() => {
      jest.clearAllTimers();
      jest.useRealTimers();
    });

    function stillnessCallback(): (isStopped: boolean) => void {
      const options = mockStartMetricsService.mock.calls[0]?.[0];
      const callback = options?.onStillnessChange;
      expect(callback).toBeDefined();
      return callback!;
    }

    it('"parado" dentro da janela de aquecimento não arma o timer de auto-pausa', async () => {
      mockStartMetricsService.mockResolvedValueOnce(metricsHandle());

      const { result } = await renderHook(() =>
        useLiveSession({ autoPausaTimeoutMs: 1000, autoPausaWarmupMs: 5000 }),
      );
      const onStillnessChange = stillnessCallback();

      await act(async () => {
        onStillnessChange(true);
      });
      // Ainda dentro do aquecimento (5000ms): mesmo passado o autoPausaTimeoutMs (1000ms), o
      // timer nunca foi armado.
      await act(async () => {
        jest.advanceTimersByTime(4000);
      });

      expect(result.current.state.status).toBe('ativa');
    });

    it('depois que a janela de aquecimento passa, "parado" volta a armar o timer normalmente', async () => {
      mockStartMetricsService.mockResolvedValueOnce(metricsHandle());

      const { result } = await renderHook(() =>
        useLiveSession({ autoPausaTimeoutMs: 1000, autoPausaWarmupMs: 5000 }),
      );
      const onStillnessChange = stillnessCallback();

      // Um sinal "parado" durante o aquecimento não arma nada — e não fica "lembrado": passado
      // o aquecimento, é preciso um NOVO sinal "parado" pra armar o timer (ver teste seguinte).
      await act(async () => {
        onStillnessChange(true);
      });
      await act(async () => {
        jest.advanceTimersByTime(5000); // fim do aquecimento
      });
      expect(result.current.state.status).toBe('ativa');

      await act(async () => {
        onStillnessChange(true);
      });
      await act(async () => {
        jest.advanceTimersByTime(1000);
      });

      expect(result.current.state.status).toBe('pausada');
      expect(result.current.state.pauseOrigin).toBe('auto');
    });

    it('o aquecimento se reaplica ao RETOMAR de uma pausa manual', async () => {
      mockStartMetricsService.mockResolvedValueOnce(metricsHandle());

      const { result } = await renderHook(() =>
        useLiveSession({ autoPausaTimeoutMs: 1000, autoPausaWarmupMs: 5000 }),
      );
      const onStillnessChange = stillnessCallback();

      // Deixa o aquecimento inicial (do mount) passar por completo.
      await act(async () => {
        jest.advanceTimersByTime(5000);
      });

      await act(async () => {
        result.current.pausar();
      });
      await act(async () => {
        result.current.retomar();
      });
      expect(result.current.state.status).toBe('ativa');

      // Novo aquecimento, disparado pelo RETOMAR: "parado" logo em seguida não arma o timer.
      await act(async () => {
        onStillnessChange(true);
      });
      await act(async () => {
        jest.advanceTimersByTime(1000);
      });
      expect(result.current.state.status).toBe('ativa');

      // Passado o novo aquecimento, um novo sinal "parado" volta a armar o timer normalmente.
      await act(async () => {
        jest.advanceTimersByTime(4000); // completa os 5000ms do aquecimento pós-retomada
      });
      await act(async () => {
        onStillnessChange(true);
      });
      await act(async () => {
        jest.advanceTimersByTime(1000);
      });

      expect(result.current.state.status).toBe('pausada');
      expect(result.current.state.pauseOrigin).toBe('auto');
    });

    it('usa DEFAULT_AUTO_PAUSA_WARMUP_MS quando autoPausaWarmupMs não é passado', async () => {
      mockStartMetricsService.mockResolvedValueOnce(metricsHandle());

      const { result } = await renderHook(() => useLiveSession({ autoPausaTimeoutMs: 1000 }));
      const onStillnessChange = stillnessCallback();

      await act(async () => {
        onStillnessChange(true);
      });
      await act(async () => {
        jest.advanceTimersByTime(DEFAULT_AUTO_PAUSA_WARMUP_MS - 1);
      });
      expect(result.current.state.status).toBe('ativa');

      await act(async () => {
        jest.advanceTimersByTime(1);
      });
      expect(result.current.state.status).toBe('ativa'); // aquecimento passou, mas sem novo sinal "parado" ainda

      await act(async () => {
        onStillnessChange(true);
      });
      await act(async () => {
        jest.advanceTimersByTime(1000);
      });
      expect(result.current.state.status).toBe('pausada');
    });
  });

  describe('lembrete de pausa longa (T023)', () => {
    beforeEach(() => {
      jest.useFakeTimers();
    });

    afterEach(() => {
      // Sem isto, um timer ainda pendente de um teste anterior (ex.: componente que não foi
      // desmontado explicitamente) fica "adormecido" no relógio falso e pode disparar durante
      // o `advanceTimersByTime` de um teste seguinte, em outro `describe`.
      jest.clearAllTimers();
      jest.useRealTimers();
    });

    it('ao pausar, dispara o lembrete após DEFAULT_PAUSA_LONGA_LEMBRETE_MS', async () => {
      mockStartMetricsService.mockResolvedValueOnce(metricsHandle());

      const { result } = await renderHook(() => useLiveSession());

      await act(async () => {
        result.current.pausar();
      });
      await act(async () => {
        jest.advanceTimersByTime(DEFAULT_PAUSA_LONGA_LEMBRETE_MS);
      });

      expect(result.current.state.status).toBe('pausada');
      expect(result.current.state.lembretePausaLongaAtivo).toBe(true);
    });

    it('dispensarLembretePausaLonga desliga a flag sem sair de pausada', async () => {
      mockStartMetricsService.mockResolvedValueOnce(metricsHandle());

      const { result } = await renderHook(() => useLiveSession());

      await act(async () => {
        result.current.pausar();
      });
      await act(async () => {
        jest.advanceTimersByTime(DEFAULT_PAUSA_LONGA_LEMBRETE_MS);
      });
      expect(result.current.state.lembretePausaLongaAtivo).toBe(true);

      await act(async () => {
        result.current.dispensarLembretePausaLonga();
      });

      expect(result.current.state.status).toBe('pausada');
      expect(result.current.state.lembretePausaLongaAtivo).toBe(false);
    });

    it('retomar antes do lembrete cancela o timer', async () => {
      mockStartMetricsService.mockResolvedValueOnce(metricsHandle());

      const { result } = await renderHook(() => useLiveSession());

      await act(async () => {
        result.current.pausar();
      });
      await act(async () => {
        jest.advanceTimersByTime(DEFAULT_PAUSA_LONGA_LEMBRETE_MS - 1000);
      });
      await act(async () => {
        result.current.retomar();
      });
      // Só o suficiente pra alcançar o instante em que o lembrete original dispararia (eram
      // faltando 1000ms quando retomou) — sem chegar nem perto dos 30s da auto-trava (T022),
      // que é outro timer independente e não o que este teste quer verificar.
      await act(async () => {
        jest.advanceTimersByTime(1000);
      });

      expect(result.current.state.status).toBe('ativa');
      expect(result.current.state.lembretePausaLongaAtivo).toBe(false);
    });

    it('aceita pausaLongaLembreteMs customizado via objeto de opções (T024)', async () => {
      mockStartMetricsService.mockResolvedValueOnce(metricsHandle());

      const { result } = await renderHook(() => useLiveSession({ pausaLongaLembreteMs: 1000 }));

      await act(async () => {
        result.current.pausar();
      });
      await act(async () => {
        jest.advanceTimersByTime(1000);
      });

      expect(result.current.state.lembretePausaLongaAtivo).toBe(true);
    });

    it('no unmount, cancela o timer de lembrete (não lança depois)', async () => {
      mockStartMetricsService.mockResolvedValueOnce(metricsHandle());

      const { result, unmount } = await renderHook(() => useLiveSession());

      await act(async () => {
        result.current.pausar();
      });

      await unmount();

      await act(async () => {
        jest.advanceTimersByTime(DEFAULT_PAUSA_LONGA_LEMBRETE_MS * 2);
      });
    });
  });

  describe('persistência ao encerrar (T025)', () => {
    it('chama persistSession com id/activityType/metrics ao chegar em "encerrada"', async () => {
      mockStartMetricsService.mockResolvedValueOnce(metricsHandle());

      const { result } = await renderHook(() =>
        useLiveSession({ id: 'session-1', activityType: 'corrida' }),
      );

      await act(async () => {
        result.current.iniciarEncerramento();
      });
      await act(async () => {
        result.current.completarEncerramento();
      });
      expect(result.current.state.status).toBe('encerrada');

      expect(mockPersistSession).toHaveBeenCalledTimes(1);
      expect(mockPersistSession).toHaveBeenCalledWith({
        id: 'session-1',
        activityType: 'corrida',
        metrics: result.current.metrics,
      });
    });

    it('sem id ou activityType, não chama persistSession (plumbing incompleto é no-op seguro)', async () => {
      mockStartMetricsService.mockResolvedValueOnce(metricsHandle());

      const { result } = await renderHook(() => useLiveSession());

      await act(async () => {
        result.current.iniciarEncerramento();
      });
      await act(async () => {
        result.current.completarEncerramento();
      });
      expect(result.current.state.status).toBe('encerrada');

      expect(mockPersistSession).not.toHaveBeenCalled();
    });

    it('chama persistSession só uma vez mesmo com re-renders depois de "encerrada"', async () => {
      mockStartMetricsService.mockResolvedValueOnce(metricsHandle());

      const { result } = await renderHook(() =>
        useLiveSession({ id: 'session-1', activityType: 'corrida' }),
      );
      const options = mockStartMetricsService.mock.calls[0]?.[0];

      await act(async () => {
        result.current.iniciarEncerramento();
      });
      await act(async () => {
        result.current.completarEncerramento();
      });
      expect(mockPersistSession).toHaveBeenCalledTimes(1);

      // Uma atualização de métricas depois de "encerrada" não deveria acontecer na prática
      // (o serviço já parou), mas se acontecesse, não deveria disparar uma segunda gravação.
      await act(async () => {
        options?.onMetricsUpdate({ distanceMeters: 1, durationSeconds: 1, paceSecondsPerKm: 1 });
      });

      expect(mockPersistSession).toHaveBeenCalledTimes(1);
    });

    it('expõe persistError quando persistSession rejeita, sem derrubar a sessão', async () => {
      mockStartMetricsService.mockResolvedValueOnce(metricsHandle());
      mockPersistSession.mockReset();
      mockPersistSession.mockRejectedValueOnce(new Error('falha ao gravar a sessão'));

      const { result } = await renderHook(() =>
        useLiveSession({ id: 'session-1', activityType: 'corrida' }),
      );

      await act(async () => {
        result.current.iniciarEncerramento();
      });
      await act(async () => {
        result.current.completarEncerramento();
      });

      await waitFor(() => {
        expect(result.current.persistError).toBe('falha ao gravar a sessão');
      });
      expect(result.current.state.status).toBe('encerrada');
    });
  });

  describe('sincronização do estado vivo em `sessions` (T044)', () => {
    it('sincroniza ao montar, com id/activityType prontos', async () => {
      mockStartMetricsService.mockResolvedValueOnce(metricsHandle());

      await renderHook(() => useLiveSession({ id: 'session-1', activityType: 'corrida' }));

      await waitFor(() => {
        expect(mockUpsertLiveSessionState).toHaveBeenCalledWith({
          id: 'session-1',
          activityType: 'corrida',
          status: 'ativa',
        });
      });
    });

    it('sem id ou activityType, não sincroniza (plumbing incompleto é no-op seguro)', async () => {
      mockStartMetricsService.mockResolvedValueOnce(metricsHandle());

      await renderHook(() => useLiveSession());

      expect(mockUpsertLiveSessionState).not.toHaveBeenCalled();
    });

    it('sincroniza de novo a cada mudança de status (ex.: pausar/travar)', async () => {
      mockStartMetricsService.mockResolvedValueOnce(metricsHandle());

      const { result } = await renderHook(() =>
        useLiveSession({ id: 'session-1', activityType: 'corrida' }),
      );
      await waitFor(() =>
        expect(mockUpsertLiveSessionState).toHaveBeenCalledWith(
          expect.objectContaining({ status: 'ativa' }),
        ),
      );

      await act(async () => {
        result.current.pausar();
      });
      await waitFor(() =>
        expect(mockUpsertLiveSessionState).toHaveBeenCalledWith(
          expect.objectContaining({ status: 'pausada' }),
        ),
      );

      // TRAVAR só sai de "ativa" (state-machine.ts) — retoma antes de travar.
      await act(async () => {
        result.current.retomar();
      });
      await act(async () => {
        result.current.travar();
      });
      await waitFor(() =>
        expect(mockUpsertLiveSessionState).toHaveBeenCalledWith(
          expect.objectContaining({ status: 'travada' }),
        ),
      );
    });

    it('nunca é chamado com status "encerrada"', async () => {
      mockStartMetricsService.mockResolvedValueOnce(metricsHandle());

      const { result } = await renderHook(() =>
        useLiveSession({ id: 'session-1', activityType: 'corrida' }),
      );
      await waitFor(() =>
        expect(mockUpsertLiveSessionState).toHaveBeenCalledWith(
          expect.objectContaining({ status: 'ativa' }),
        ),
      );

      await act(async () => {
        result.current.iniciarEncerramento();
      });
      await act(async () => {
        result.current.completarEncerramento();
      });
      expect(result.current.state.status).toBe('encerrada');

      expect(mockUpsertLiveSessionState).not.toHaveBeenCalledWith(
        expect.objectContaining({ status: 'encerrada' }),
      );
    });

    it('erro no upsert não derruba o estado local da sessão (best-effort), mas fica exposto em sessionRowError', async () => {
      mockStartMetricsService.mockResolvedValueOnce(metricsHandle());
      mockUpsertLiveSessionState.mockRejectedValueOnce(new Error('sem rede'));

      const { result } = await renderHook(() =>
        useLiveSession({ id: 'session-1', activityType: 'corrida' }),
      );

      await waitFor(() =>
        expect(mockUpsertLiveSessionState).toHaveBeenCalledWith(
          expect.objectContaining({ status: 'ativa' }),
        ),
      );
      expect(result.current.state.status).toBe('ativa');
      await waitFor(() => expect(result.current.sessionRowError).toBe('sem rede'));

      await act(async () => {
        result.current.pausar();
      });
      expect(result.current.state.status).toBe('pausada');
    });

    it('sessionRowError começa null e permanece null quando o upsert dá certo', async () => {
      mockStartMetricsService.mockResolvedValueOnce(metricsHandle());

      const { result } = await renderHook(() =>
        useLiveSession({ id: 'session-1', activityType: 'corrida' }),
      );

      expect(result.current.sessionRowError).toBeNull();
      await waitFor(() => expect(mockUpsertLiveSessionState).toHaveBeenCalled());
      expect(result.current.sessionRowError).toBeNull();
    });

    it('uma tentativa seguinte bem-sucedida limpa um sessionRowError anterior (recuperação)', async () => {
      mockStartMetricsService.mockResolvedValueOnce(metricsHandle());
      mockUpsertLiveSessionState.mockRejectedValueOnce(new Error('sem rede'));

      const { result } = await renderHook(() =>
        useLiveSession({ id: 'session-1', activityType: 'corrida' }),
      );
      await waitFor(() => expect(result.current.sessionRowError).toBe('sem rede'));

      await act(async () => {
        result.current.pausar();
      });

      await waitFor(() =>
        expect(mockUpsertLiveSessionState).toHaveBeenCalledWith(
          expect.objectContaining({ status: 'pausada' }),
        ),
      );
      await waitFor(() => expect(result.current.sessionRowError).toBeNull());
    });
  });

  describe('presença "treinando agora" (T030)', () => {
    it('transmite presença ao entrar em "ativa", com id/activityType prontos', async () => {
      mockStartMetricsService.mockResolvedValueOnce(metricsHandle());

      await renderHook(() => useLiveSession({ id: 'session-1', activityType: 'corrida' }));

      await waitFor(() => {
        expect(mockStartPresenceBroadcast).toHaveBeenCalledWith({
          activityType: 'corrida',
          sessionId: 'session-1',
        });
      });
    });

    it('sem id ou activityType, não transmite presença (plumbing incompleto é no-op seguro)', async () => {
      mockStartMetricsService.mockResolvedValueOnce(metricsHandle());

      await renderHook(() => useLiveSession());

      expect(mockStartPresenceBroadcast).not.toHaveBeenCalled();
    });

    it('para de transmitir (stop) ao sair de "ativa"', async () => {
      mockStartMetricsService.mockResolvedValueOnce(metricsHandle());
      const stop = jest.fn<() => Promise<void>>().mockResolvedValue(undefined);
      mockStartPresenceBroadcast.mockResolvedValueOnce(presenceHandle(stop));

      const { result } = await renderHook(() =>
        useLiveSession({ id: 'session-1', activityType: 'corrida' }),
      );
      await waitFor(() => expect(mockStartPresenceBroadcast).toHaveBeenCalledTimes(1));

      await act(async () => {
        result.current.pausar();
      });

      await waitFor(() => expect(stop).toHaveBeenCalledTimes(1));
    });

    it('retomar depois de pausar transmite presença de novo', async () => {
      mockStartMetricsService.mockResolvedValueOnce(metricsHandle());

      const { result } = await renderHook(() =>
        useLiveSession({ id: 'session-1', activityType: 'corrida' }),
      );
      await waitFor(() => expect(mockStartPresenceBroadcast).toHaveBeenCalledTimes(1));

      await act(async () => {
        result.current.pausar();
      });
      await act(async () => {
        result.current.retomar();
      });

      await waitFor(() => expect(mockStartPresenceBroadcast).toHaveBeenCalledTimes(2));
    });

    it('erro ao transmitir presença não derruba a sessão (best-effort)', async () => {
      mockStartMetricsService.mockResolvedValueOnce(metricsHandle());
      mockStartPresenceBroadcast.mockRejectedValueOnce(new Error('sem rede'));

      const { result } = await renderHook(() =>
        useLiveSession({ id: 'session-1', activityType: 'corrida' }),
      );

      await waitFor(() => expect(mockStartPresenceBroadcast).toHaveBeenCalledTimes(1));
      expect(result.current.state.status).toBe('ativa');
    });

    it('no unmount enquanto ativa, para de transmitir presença', async () => {
      mockStartMetricsService.mockResolvedValueOnce(metricsHandle());
      const stop = jest.fn<() => Promise<void>>().mockResolvedValue(undefined);
      mockStartPresenceBroadcast.mockResolvedValueOnce(presenceHandle(stop));

      const { unmount } = await renderHook(() =>
        useLiveSession({ id: 'session-1', activityType: 'corrida' }),
      );
      await waitFor(() => expect(mockStartPresenceBroadcast).toHaveBeenCalledTimes(1));

      await unmount();

      await waitFor(() => expect(stop).toHaveBeenCalledTimes(1));
    });
  });

  describe('broadcast de métricas/estado (T033)', () => {
    it('assina o canal da sessão assim que o id existe', async () => {
      mockStartMetricsService.mockResolvedValueOnce(metricsHandle());

      await renderHook(() => useLiveSession({ id: 'session-1', activityType: 'corrida' }));

      await waitFor(() => {
        expect(mockStartSessionBroadcast).toHaveBeenCalledWith(
          'session-1',
          expect.objectContaining({ onIncentive: expect.any(Function) }),
        );
      });
    });

    it('sem id, não assina o canal da sessão (plumbing incompleto é no-op seguro)', async () => {
      mockStartMetricsService.mockResolvedValueOnce(metricsHandle());

      await renderHook(() => useLiveSession());

      expect(mockStartSessionBroadcast).not.toHaveBeenCalled();
    });

    it('ao assinar, transmite o status e as métricas atuais', async () => {
      mockStartMetricsService.mockResolvedValueOnce(metricsHandle());
      const handle = sessionBroadcastHandle();
      mockStartSessionBroadcast.mockResolvedValueOnce(handle);

      await renderHook(() => useLiveSession({ id: 'session-1', activityType: 'corrida' }));

      await waitFor(() => expect(handle.sendState).toHaveBeenCalledWith('ativa'));
      expect(handle.sendMetrics).toHaveBeenCalledWith({
        distanceMeters: 0,
        durationSeconds: 0,
        paceSecondsPerKm: null,
      });
    });

    it('transmite o novo status a cada mudança (inclusive fora de "ativa")', async () => {
      mockStartMetricsService.mockResolvedValueOnce(metricsHandle());
      const handle = sessionBroadcastHandle();
      mockStartSessionBroadcast.mockResolvedValueOnce(handle);

      const { result } = await renderHook(() =>
        useLiveSession({ id: 'session-1', activityType: 'corrida' }),
      );
      await waitFor(() => expect(handle.sendState).toHaveBeenCalledWith('ativa'));

      await act(async () => {
        result.current.pausar();
      });

      await waitFor(() => expect(handle.sendState).toHaveBeenCalledWith('pausada'));
    });

    it('transmite novas métricas a cada atualização', async () => {
      mockStartMetricsService.mockResolvedValueOnce(metricsHandle());
      const handle = sessionBroadcastHandle();
      mockStartSessionBroadcast.mockResolvedValueOnce(handle);

      await renderHook(() => useLiveSession({ id: 'session-1', activityType: 'corrida' }));
      await waitFor(() => expect(mockStartSessionBroadcast).toHaveBeenCalledTimes(1));
      const options = mockStartMetricsService.mock.calls[0]?.[0];

      const novasMetricas: SessionMetrics = {
        distanceMeters: 250,
        durationSeconds: 120,
        paceSecondsPerKm: 480,
      };
      await act(async () => {
        options?.onMetricsUpdate(novasMetricas);
      });

      await waitFor(() => expect(handle.sendMetrics).toHaveBeenCalledWith(novasMetricas));
    });

    it('erro ao assinar o canal da sessão não derruba a sessão (best-effort)', async () => {
      mockStartMetricsService.mockResolvedValueOnce(metricsHandle());
      mockStartSessionBroadcast.mockRejectedValueOnce(new Error('sem rede'));

      const { result } = await renderHook(() =>
        useLiveSession({ id: 'session-1', activityType: 'corrida' }),
      );

      await waitFor(() => expect(mockStartSessionBroadcast).toHaveBeenCalledTimes(1));
      expect(result.current.state.status).toBe('ativa');
    });

    it('no unmount, para de transmitir (stop) o canal da sessão', async () => {
      mockStartMetricsService.mockResolvedValueOnce(metricsHandle());
      const handle = sessionBroadcastHandle();
      mockStartSessionBroadcast.mockResolvedValueOnce(handle);

      const { unmount } = await renderHook(() =>
        useLiveSession({ id: 'session-1', activityType: 'corrida' }),
      );
      await waitFor(() => expect(mockStartSessionBroadcast).toHaveBeenCalledTimes(1));

      await unmount();

      await waitFor(() => expect(handle.stop).toHaveBeenCalledTimes(1));
    });

    it('se desmontar antes do canal assinar, chama stop() assim que ele assinar (não vaza)', async () => {
      mockStartMetricsService.mockResolvedValueOnce(metricsHandle());
      const handle = sessionBroadcastHandle();
      let resolveStart: ((handle: SessionBroadcastHandle) => void) | undefined;
      mockStartSessionBroadcast.mockReturnValueOnce(
        new Promise((resolve) => {
          resolveStart = resolve;
        }),
      );

      const { unmount } = await renderHook(() =>
        useLiveSession({ id: 'session-1', activityType: 'corrida' }),
      );
      // Espera o `subscribe` (via startSessionBroadcast) já ter sido disparado — este teste quer
      // desmontar enquanto ELE está pendente, não enquanto o upsert de `sessions` (que agora o
      // antecede) ainda está pendente.
      await waitFor(() => expect(mockStartSessionBroadcast).toHaveBeenCalledTimes(1));

      await unmount();

      resolveStart?.(handle);

      await waitFor(() => expect(handle.stop).toHaveBeenCalledTimes(1));
    });

    it('espera a linha de `sessions` existir (upsertLiveSessionState) antes de assinar o canal da sessão', async () => {
      mockStartMetricsService.mockResolvedValueOnce(metricsHandle());
      let resolveUpsert: (() => void) | undefined;
      // Sem `.mockReset()`: o efeito de upsert roda mais de uma vez por montagem (o próprio
      // hook despacha INICIAR no mount, mudando `state.status` — nova rodada do efeito). Só a
      // PRIMEIRA chamada precisa ficar pendente pra este teste; as demais caem no
      // `mockResolvedValue(undefined)` padrão do `beforeEach` do arquivo.
      mockUpsertLiveSessionState.mockReturnValueOnce(
        new Promise((resolve) => {
          resolveUpsert = resolve;
        }),
      );

      await renderHook(() => useLiveSession({ id: 'session-1', activityType: 'corrida' }));

      expect(mockStartSessionBroadcast).not.toHaveBeenCalled();

      await act(async () => {
        resolveUpsert?.();
      });

      await waitFor(() => expect(mockStartSessionBroadcast).toHaveBeenCalledTimes(1));
    });

    it('mesmo se o upsert de `sessions` falhar, assina o canal da sessão do mesmo jeito (best-effort)', async () => {
      mockStartMetricsService.mockResolvedValueOnce(metricsHandle());
      mockUpsertLiveSessionState.mockRejectedValueOnce(new Error('sem rede'));

      await renderHook(() => useLiveSession({ id: 'session-1', activityType: 'corrida' }));

      await waitFor(() => expect(mockStartSessionBroadcast).toHaveBeenCalledTimes(1));
    });

    it('sem id/activityType (upsert nunca roda), assina o canal da sessão imediatamente do mesmo jeito', async () => {
      mockStartMetricsService.mockResolvedValueOnce(metricsHandle());

      await renderHook(() => useLiveSession({ id: 'session-1' })); // sem activityType

      expect(mockUpsertLiveSessionState).not.toHaveBeenCalled();
      await waitFor(() => expect(mockStartSessionBroadcast).toHaveBeenCalledTimes(1));
    });

    it('desmontar enquanto ainda espera o upsert inicial nunca chega a assinar o canal da sessão', async () => {
      mockStartMetricsService.mockResolvedValueOnce(metricsHandle());
      mockUpsertLiveSessionState.mockReturnValueOnce(new Promise(() => {})); // nunca resolve

      const { unmount } = await renderHook(() =>
        useLiveSession({ id: 'session-1', activityType: 'corrida' }),
      );
      await unmount();

      expect(mockStartSessionBroadcast).not.toHaveBeenCalled();
    });

    it('T044: onResubscribed reenvia o status/métricas ATUAIS (não os de quando o canal assinou)', async () => {
      mockStartMetricsService.mockResolvedValueOnce(metricsHandle());
      const handle = sessionBroadcastHandle();
      mockStartSessionBroadcast.mockResolvedValueOnce(handle);

      const { result } = await renderHook(() =>
        useLiveSession({ id: 'session-1', activityType: 'corrida' }),
      );
      await waitFor(() => expect(mockStartSessionBroadcast).toHaveBeenCalledTimes(1));
      const events = mockStartSessionBroadcast.mock.calls[0]?.[1];
      expect(events?.onResubscribed).toEqual(expect.any(Function));

      await act(async () => {
        result.current.pausar();
      });
      await waitFor(() => expect(handle.sendState).toHaveBeenCalledWith('pausada'));

      const novasMetricas: SessionMetrics = {
        distanceMeters: 42,
        durationSeconds: 30,
        paceSecondsPerKm: 700,
      };
      const options = mockStartMetricsService.mock.calls[0]?.[0];
      await act(async () => {
        options?.onMetricsUpdate(novasMetricas);
      });
      await waitFor(() => expect(handle.sendMetrics).toHaveBeenCalledWith(novasMetricas));

      (handle.sendState as jest.Mock).mockClear();
      (handle.sendMetrics as jest.Mock).mockClear();

      await act(async () => {
        events?.onResubscribed?.();
      });

      expect(handle.sendState).toHaveBeenCalledWith('pausada');
      expect(handle.sendMetrics).toHaveBeenCalledWith(novasMetricas);
    });
  });

  describe('recepção de incentivos (T038)', () => {
    it('estado inicial da fila de incentivos: sem current, contador zerado', async () => {
      mockStartMetricsService.mockResolvedValueOnce(metricsHandle());

      const { result } = await renderHook(() =>
        useLiveSession({ id: 'session-1', activityType: 'corrida' }),
      );

      expect(result.current.incentiveQueue.current).toBeNull();
      expect(result.current.incentiveQueue.totalReceivedThisSession).toBe(0);
    });

    it('um evento `incentive` fresco recebido no canal vira `incentiveQueue.current`', async () => {
      mockStartMetricsService.mockResolvedValueOnce(metricsHandle());

      const { result } = await renderHook(() =>
        useLiveSession({ id: 'session-1', activityType: 'corrida' }),
      );
      await waitFor(() => expect(mockStartSessionBroadcast).toHaveBeenCalledTimes(1));
      const events = mockStartSessionBroadcast.mock.calls[0]?.[1];

      await act(async () => {
        events?.onIncentive?.({
          incentiveId: 'inc-1',
          senderId: 'friend-1',
          recipientId: 'athlete-1',
          type: 'bora',
          sentAt: new Date().toISOString(),
        });
      });

      expect(result.current.incentiveQueue.current).toEqual(
        expect.objectContaining({ incentiveId: 'inc-1', type: 'bora' }),
      );
      expect(result.current.incentiveQueue.totalReceivedThisSession).toBe(1);
    });

    it('notifyIncentivePlaybackFinished() promove o próximo item da fila', async () => {
      mockStartMetricsService.mockResolvedValueOnce(metricsHandle());

      const { result } = await renderHook(() =>
        useLiveSession({ id: 'session-1', activityType: 'corrida' }),
      );
      await waitFor(() => expect(mockStartSessionBroadcast).toHaveBeenCalledTimes(1));
      const events = mockStartSessionBroadcast.mock.calls[0]?.[1];

      const now = Date.now();
      await act(async () => {
        events?.onIncentive?.({
          incentiveId: 'inc-1',
          senderId: 'friend-1',
          recipientId: 'athlete-1',
          type: 'bora',
          sentAt: new Date(now).toISOString(),
        });
        events?.onIncentive?.({
          incentiveId: 'inc-2',
          senderId: 'friend-2',
          recipientId: 'athlete-1',
          type: 'bora',
          sentAt: new Date(now + 100).toISOString(),
        });
      });
      expect(result.current.incentiveQueue.current?.incentiveId).toBe('inc-1');

      await act(async () => {
        result.current.notifyIncentivePlaybackFinished();
      });

      expect(result.current.incentiveQueue.current?.incentiveId).toBe('inc-2');
    });

    it('descarta um evento `incentive` cujo recipientId não é o do usuário autenticado (defesa em profundidade)', async () => {
      mockStartMetricsService.mockResolvedValueOnce(metricsHandle());
      mockGetUser.mockResolvedValue({ data: { user: { id: 'athlete-1' } }, error: null });

      const { result } = await renderHook(() =>
        useLiveSession({ id: 'session-1', activityType: 'corrida' }),
      );
      await waitFor(() => expect(mockStartSessionBroadcast).toHaveBeenCalledTimes(1));
      // Garante que a resolução do próprio usuário (assíncrona) já terminou antes de simular o
      // evento forjado — senão o teste passaria "por acidente" com `ownUserIdRef.current` ainda
      // `null`, sem validar o comportamento real.
      await waitFor(() => expect(mockGetUser).toHaveBeenCalled());
      const events = mockStartSessionBroadcast.mock.calls[0]?.[1];

      await act(async () => {
        events?.onIncentive?.({
          incentiveId: 'inc-forjado',
          senderId: 'friend-1',
          recipientId: 'outro-usuario',
          type: 'bora',
          sentAt: new Date().toISOString(),
        });
      });

      expect(result.current.incentiveQueue.current).toBeNull();
      expect(result.current.incentiveQueue.totalReceivedThisSession).toBe(0);
    });
  });
});
