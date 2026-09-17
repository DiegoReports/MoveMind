// T018 — testes do cálculo de métricas da sessão (plan §5/§10.3, spec RNF-04).
// TDD: escrito e rodado ANTES de `metrics-calculator.ts` existir; deve falhar primeiro.
// Cobre: distância (Haversine), duração, ritmo, buffer local (nada é descartado), pausa
// não avança métricas, e reconciliação de um "buraco" no fluxo de amostras (gap de tempo).
import { describe, expect, it } from '@jest/globals';

import {
  addSample,
  calculateSessionMetrics,
  createMetricsBuffer,
  GAP_THRESHOLD_MS,
  getMetrics,
  haversineDistanceMeters,
  MIN_DISTANCE_METERS_FOR_PACE,
  type LocationSample,
  type MetricsBuffer,
  type MetricsSample,
} from '@/features/session/metrics-calculator';

const EARTH_RADIUS_METERS = 6_371_000;

function ponto(latitude: number, longitude: number, timestampMs: number): LocationSample {
  return { latitude, longitude, timestampMs };
}

function amostra(
  location: LocationSample,
  sessionStatus: MetricsSample['sessionStatus'] = 'ativa',
): MetricsSample {
  return { location, sessionStatus };
}

describe('haversineDistanceMeters', () => {
  it('é 0 entre dois pontos idênticos', () => {
    const p = ponto(-23.55, -46.63, 0);
    expect(haversineDistanceMeters(p, p)).toBe(0);
  });

  it('ao longo de um meridiano (mesma longitude) corresponde a R × Δlat em radianos', () => {
    // Caso especial exato do Haversine quando Δlon = 0: distância = R × Δlat(rad).
    const deltaLatGraus = 0.001;
    const esperado = EARTH_RADIUS_METERS * (deltaLatGraus * (Math.PI / 180));
    const a = ponto(0, 0, 0);
    const b = ponto(deltaLatGraus, 0, 0);
    expect(haversineDistanceMeters(a, b)).toBeCloseTo(esperado, 4);
  });

  it('é simétrica: distância(A, B) === distância(B, A)', () => {
    const a = ponto(10, 20, 0);
    const b = ponto(10.01, 20.02, 0);
    expect(haversineDistanceMeters(a, b)).toBeCloseTo(haversineDistanceMeters(b, a), 8);
  });

  it('cresce com a diferença de longitude, mantendo a latitude fixa', () => {
    const origem = ponto(-23.5, -46.6, 0);
    const perto = ponto(-23.5, -46.599, 0);
    const longe = ponto(-23.5, -46.5, 0);
    expect(haversineDistanceMeters(origem, longe)).toBeGreaterThan(
      haversineDistanceMeters(origem, perto),
    );
  });
});

describe('getMetrics', () => {
  it('buffer vazio: distância e duração 0, ritmo nulo (nada a dividir)', () => {
    const metrics = getMetrics(createMetricsBuffer());
    expect(metrics).toEqual({ distanceMeters: 0, durationSeconds: 0, paceSecondsPerKm: null });
  });

  it('calcula segundos por km a partir de distância/duração acumuladas', () => {
    const buffer: MetricsBuffer = {
      samples: [],
      distanceMeters: 2000,
      durationSeconds: 600,
      lastAccumulatingSample: null,
    };
    expect(getMetrics(buffer).paceSecondsPerKm).toBe(300);
  });

  it('ritmo é nulo (não Infinity) quando a distância ainda é 0', () => {
    const buffer: MetricsBuffer = {
      samples: [],
      distanceMeters: 0,
      durationSeconds: 120,
      lastAccumulatingSample: null,
    };
    expect(getMetrics(buffer).paceSecondsPerKm).toBeNull();
  });

  it('ritmo é nulo abaixo do piso mínimo de distância (bug de campo: jitter de GPS no início da sessão gera um ritmo astronômico)', () => {
    // Duas leituras de GPS bem próximas em tempo, antes do GPS "assentar", podem ter um jitter
    // Haversine de poucos milímetros/centímetros — positivo, mas ínfimo. Sem o piso, isso passa
    // pelo guard `distanceMeters > 0` e gera uma divisão quase por zero (relatado em campo como
    // "157997:33 /km").
    const buffer: MetricsBuffer = {
      samples: [],
      distanceMeters: 0.5,
      durationSeconds: 120,
      lastAccumulatingSample: null,
    };
    expect(getMetrics(buffer).paceSecondsPerKm).toBeNull();
  });

  it('ritmo é calculado normalmente exatamente no piso mínimo de distância (limite inclusivo)', () => {
    const buffer: MetricsBuffer = {
      samples: [],
      distanceMeters: MIN_DISTANCE_METERS_FOR_PACE,
      durationSeconds: 60,
      lastAccumulatingSample: null,
    };
    expect(getMetrics(buffer).paceSecondsPerKm).toBe(6000);
  });

  it('ritmo é calculado normalmente logo acima do piso mínimo de distância', () => {
    const buffer: MetricsBuffer = {
      samples: [],
      distanceMeters: MIN_DISTANCE_METERS_FOR_PACE + 0.5,
      durationSeconds: 63,
      lastAccumulatingSample: null,
    };
    expect(getMetrics(buffer).paceSecondsPerKm).toBeCloseTo(6000, 0);
  });
});

describe('addSample — acumulação normal (sessão "ativa")', () => {
  it('a primeira amostra só ancora a referência: não soma distância nem duração', () => {
    const buffer = addSample(createMetricsBuffer(), amostra(ponto(0, 0, 0)));
    expect(getMetrics(buffer)).toEqual({
      distanceMeters: 0,
      durationSeconds: 0,
      paceSecondsPerKm: null,
    });
  });

  it('soma distância e duração entre amostras consecutivas "ativa"', () => {
    let buffer = createMetricsBuffer();
    buffer = addSample(buffer, amostra(ponto(0, 0, 0)));
    buffer = addSample(buffer, amostra(ponto(0.001, 0, 2000))); // +2s, ~111.19m
    buffer = addSample(buffer, amostra(ponto(0.002, 0, 4000))); // +2s, ~111.19m

    const metrics = getMetrics(buffer);
    const trecho = EARTH_RADIUS_METERS * (0.001 * (Math.PI / 180));
    expect(metrics.durationSeconds).toBe(4);
    expect(metrics.distanceMeters).toBeCloseTo(trecho * 2, 3);
  });

  it('nunca perde amostras cruas no buffer, mesmo que não contem para as métricas', () => {
    let buffer = createMetricsBuffer();
    buffer = addSample(buffer, amostra(ponto(0, 0, 0)));
    buffer = addSample(buffer, amostra(ponto(0.001, 0, 2000)));
    expect(buffer.samples).toHaveLength(2);
  });
});

describe('addSample — pausa congela as métricas (spec C2/C6)', () => {
  it('amostras com sessionStatus "pausada" não avançam distância nem duração', () => {
    let buffer = createMetricsBuffer();
    buffer = addSample(buffer, amostra(ponto(0, 0, 0)));
    buffer = addSample(buffer, amostra(ponto(0, 0, 2000), 'pausada'));
    buffer = addSample(buffer, amostra(ponto(0, 0, 4000), 'pausada'));

    expect(getMetrics(buffer)).toEqual({
      distanceMeters: 0,
      durationSeconds: 0,
      paceSecondsPerKm: null,
    });
  });

  it('ao retomar, não soma de volta um salto do ponto anterior à pausa até o ponto de retomada', () => {
    let buffer = createMetricsBuffer();
    buffer = addSample(buffer, amostra(ponto(0, 0, 0))); // ativa
    buffer = addSample(buffer, amostra(ponto(0.001, 0, 2000), 'pausada')); // moveu-se pausado
    buffer = addSample(buffer, amostra(ponto(0.002, 0, 4000), 'pausada'));
    buffer = addSample(buffer, amostra(ponto(0.002, 0, 6000))); // retoma aqui: só ancora, sem salto
    buffer = addSample(buffer, amostra(ponto(0.003, 0, 8000))); // +2s, ~111.19m — este sim conta

    const metrics = getMetrics(buffer);
    const trecho = EARTH_RADIUS_METERS * (0.001 * (Math.PI / 180));
    expect(metrics.durationSeconds).toBe(2); // só o trecho pós-retomada
    expect(metrics.distanceMeters).toBeCloseTo(trecho, 3);
  });

  it('todas as amostras (inclusive as de pausa) continuam no buffer local — o treino nunca se perde', () => {
    let buffer = createMetricsBuffer();
    buffer = addSample(buffer, amostra(ponto(0, 0, 0)));
    buffer = addSample(buffer, amostra(ponto(0.001, 0, 2000), 'pausada'));
    buffer = addSample(buffer, amostra(ponto(0.002, 0, 4000), 'pausada'));
    buffer = addSample(buffer, amostra(ponto(0.002, 0, 6000)));
    expect(buffer.samples).toHaveLength(4);
  });
});

describe('addSample — reconciliação de "buraco" no fluxo de amostras (gap ~ rede/GPS instável)', () => {
  it('um gap de tempo acima do limiar não soma o salto de distância daquele trecho, mas não perde o que já foi acumulado', () => {
    let buffer = createMetricsBuffer();
    buffer = addSample(buffer, amostra(ponto(0, 0, 0)));
    buffer = addSample(buffer, amostra(ponto(0.001, 0, 2000))); // normal: +2s, ~111.19m
    const distanciaAntesDoGap = getMetrics(buffer).distanceMeters;
    expect(distanciaAntesDoGap).toBeGreaterThan(0);

    // Gap: 20s de silêncio (> GAP_THRESHOLD_MS) e um salto de posição enorme (~5.4km) —
    // fisicamente implausível num trecho de corrida/caminhada; deve ser descartado.
    buffer = addSample(buffer, amostra(ponto(0.05, 0, 2000 + 20_000)));
    const metricsAposGap = getMetrics(buffer);

    expect(metricsAposGap.distanceMeters).toBeCloseTo(distanciaAntesDoGap, 6); // nada somado
    expect(metricsAposGap.durationSeconds).toBe(22); // mas o relógio do treino não parou
  });

  it('depois do gap, volta a contar normalmente a partir do novo ponto (reconciliação)', () => {
    let buffer = createMetricsBuffer();
    buffer = addSample(buffer, amostra(ponto(0, 0, 0)));
    buffer = addSample(buffer, amostra(ponto(0.001, 0, 2000)));
    buffer = addSample(buffer, amostra(ponto(0.05, 0, 22_000))); // gap, descartado
    buffer = addSample(buffer, amostra(ponto(0.0501, 0, 23_000))); // +1s, trecho normal

    const trechoNormal1 = EARTH_RADIUS_METERS * (0.001 * (Math.PI / 180));
    const trechoNormal2 = EARTH_RADIUS_METERS * (0.0001 * (Math.PI / 180));
    const metrics = getMetrics(buffer);

    expect(metrics.durationSeconds).toBe(23); // 2s + 20s (gap) + 1s
    expect(metrics.distanceMeters).toBeCloseTo(trechoNormal1 + trechoNormal2, 3);
  });

  it('um intervalo exatamente no limiar (não acima dele) ainda conta como normal', () => {
    let buffer = createMetricsBuffer();
    buffer = addSample(buffer, amostra(ponto(0, 0, 0)));
    buffer = addSample(buffer, amostra(ponto(0.001, 0, GAP_THRESHOLD_MS)));

    const trecho = EARTH_RADIUS_METERS * (0.001 * (Math.PI / 180));
    expect(getMetrics(buffer).distanceMeters).toBeCloseTo(trecho, 3);
  });

  it('um intervalo 1ms acima do limiar já é tratado como gap', () => {
    let buffer = createMetricsBuffer();
    buffer = addSample(buffer, amostra(ponto(0, 0, 0)));
    buffer = addSample(buffer, amostra(ponto(0.001, 0, GAP_THRESHOLD_MS + 1)));

    expect(getMetrics(buffer).distanceMeters).toBe(0);
  });
});

describe('addSample — amostra fora de ordem/duplicada é no-op seguro', () => {
  it('timestamp igual ou anterior ao da última amostra não soma nada e não lança', () => {
    let buffer = createMetricsBuffer();
    buffer = addSample(buffer, amostra(ponto(0, 0, 5000)));
    expect(() => addSample(buffer, amostra(ponto(0.001, 0, 3000)))).not.toThrow();

    buffer = addSample(buffer, amostra(ponto(0.001, 0, 3000)));
    expect(getMetrics(buffer).distanceMeters).toBe(0);
    expect(getMetrics(buffer).durationSeconds).toBe(0);
  });

  it('depois de uma amostra fora de ordem, a contagem retoma normalmente a partir dela', () => {
    let buffer = createMetricsBuffer();
    buffer = addSample(buffer, amostra(ponto(0, 0, 5000)));
    buffer = addSample(buffer, amostra(ponto(0.001, 0, 3000))); // fora de ordem: reancora
    buffer = addSample(buffer, amostra(ponto(0.002, 0, 5000))); // +2s a partir da reancoragem

    const trecho = EARTH_RADIUS_METERS * (0.001 * (Math.PI / 180));
    expect(getMetrics(buffer).durationSeconds).toBe(2);
    expect(getMetrics(buffer).distanceMeters).toBeCloseTo(trecho, 3);
  });
});

describe('calculateSessionMetrics — conveniência sobre uma lista completa de amostras', () => {
  it('produz o mesmo resultado que acumular amostra por amostra com addSample', () => {
    const amostras: MetricsSample[] = [
      amostra(ponto(0, 0, 0)),
      amostra(ponto(0.001, 0, 2000)),
      amostra(ponto(0.001, 0, 4000), 'pausada'),
      amostra(ponto(0.002, 0, 6000)),
      amostra(ponto(0.003, 0, 8000)),
    ];

    const viaConveniencia = calculateSessionMetrics(amostras);
    const viaBuffer = getMetrics(amostras.reduce(addSample, createMetricsBuffer()));

    expect(viaConveniencia).toEqual(viaBuffer);
  });
});
