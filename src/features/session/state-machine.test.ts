// T016 — testes da máquina de estados da sessão (plan §5, spec §5/§6.1, constitution §4.6/§9).
// TDD: este arquivo é escrito e rodado ANTES de `state-machine.ts` existir; deve falhar primeiro.
import { describe, expect, it } from '@jest/globals';

import {
  createInitialSessionState,
  sessionReducer,
  type SessionAction,
  type SessionState,
} from '@/features/session/state-machine';

/** Todos os tipos de ação existentes — usado para varrer "toque único nunca encerra" e o estado terminal. */
const todasAsAcoes: SessionAction[] = [
  { type: 'INICIAR' },
  { type: 'PAUSAR' },
  { type: 'RETOMAR' },
  { type: 'AUTO_PAUSA_DISPARADA' },
  { type: 'TRAVAR' },
  { type: 'AUTO_TRAVA_DISPARADA' },
  { type: 'DESTRAVAR_HOLD_COMPLETO' },
  { type: 'ENCERRAR_HOLD_INICIADO' },
  { type: 'ENCERRAR_HOLD_CANCELADO' },
  { type: 'ENCERRAR_HOLD_COMPLETO' },
  { type: 'LEMBRETE_PAUSA_LONGA_DISPARADO' },
  { type: 'LEMBRETE_PAUSA_LONGA_DISPENSADO' },
];

function estadoEm(status: SessionState['status'], extra?: Partial<SessionState>): SessionState {
  return { ...createInitialSessionState(), status, ...extra };
}

describe('máquina de estados da sessão (T016/T017)', () => {
  describe('estado inicial', () => {
    it('começa em "iniciando", sem estado anterior e sem lembrete ativo', () => {
      const estado = createInitialSessionState();
      expect(estado.status).toBe('iniciando');
      expect(estado.previousStatus).toBeNull();
      expect(estado.lembretePausaLongaAtivo).toBe(false);
    });
  });

  describe('sequência básica de transições válidas (C1, C2)', () => {
    it('INICIAR leva de "iniciando" para "ativa"', () => {
      const resultado = sessionReducer(createInitialSessionState(), { type: 'INICIAR' });
      expect(resultado.status).toBe('ativa');
    });

    it('PAUSAR (1 toque) leva de "ativa" para "pausada"', () => {
      const resultado = sessionReducer(estadoEm('ativa'), { type: 'PAUSAR' });
      expect(resultado.status).toBe('pausada');
    });

    it('RETOMAR (1 toque) leva de "pausada" de volta para "ativa" — pausar é reversível', () => {
      const resultado = sessionReducer(estadoEm('pausada'), { type: 'RETOMAR' });
      expect(resultado.status).toBe('ativa');
    });
  });

  describe('"um toque nunca encerra" (C3, RF-03)', () => {
    it.each(['ativa', 'pausada'] as const)(
      'nenhuma ação única a partir de "%s" resulta em "encerrada"',
      (statusInicial) => {
        for (const acao of todasAsAcoes) {
          const resultado = sessionReducer(estadoEm(statusInicial), acao);
          expect(resultado.status).not.toBe('encerrada');
        }
      },
    );
  });

  describe('encerrar exige hold completo; soltar antes cancela (C4, RF-02)', () => {
    it('ENCERRAR_HOLD_INICIADO a partir de "ativa" leva a "encerrando" e lembra o estado anterior', () => {
      const resultado = sessionReducer(estadoEm('ativa'), { type: 'ENCERRAR_HOLD_INICIADO' });
      expect(resultado.status).toBe('encerrando');
      expect(resultado.previousStatus).toBe('ativa');
    });

    it('ENCERRAR_HOLD_INICIADO a partir de "pausada" leva a "encerrando" e lembra "pausada"', () => {
      const resultado = sessionReducer(estadoEm('pausada'), { type: 'ENCERRAR_HOLD_INICIADO' });
      expect(resultado.status).toBe('encerrando');
      expect(resultado.previousStatus).toBe('pausada');
    });

    it('ENCERRAR_HOLD_COMPLETO a partir de "encerrando" leva a "encerrada"', () => {
      const emEncerramento = sessionReducer(estadoEm('ativa'), {
        type: 'ENCERRAR_HOLD_INICIADO',
      });
      const resultado = sessionReducer(emEncerramento, { type: 'ENCERRAR_HOLD_COMPLETO' });
      expect(resultado.status).toBe('encerrada');
    });

    it('ENCERRAR_HOLD_CANCELADO (soltou antes) volta para "ativa" quando veio de "ativa"', () => {
      const emEncerramento = sessionReducer(estadoEm('ativa'), {
        type: 'ENCERRAR_HOLD_INICIADO',
      });
      const resultado = sessionReducer(emEncerramento, { type: 'ENCERRAR_HOLD_CANCELADO' });
      expect(resultado.status).toBe('ativa');
    });

    it('ENCERRAR_HOLD_CANCELADO (soltou antes) volta para "pausada" quando veio de "pausada"', () => {
      const emEncerramento = sessionReducer(estadoEm('pausada'), {
        type: 'ENCERRAR_HOLD_INICIADO',
      });
      const resultado = sessionReducer(emEncerramento, { type: 'ENCERRAR_HOLD_CANCELADO' });
      expect(resultado.status).toBe('pausada');
    });

    it('nunca vai direto para "encerrada" sem passar por "encerrando"', () => {
      const resultado = sessionReducer(estadoEm('ativa'), { type: 'ENCERRAR_HOLD_COMPLETO' });
      expect(resultado.status).not.toBe('encerrada');
      expect(resultado.status).toBe('ativa');
    });
  });

  describe('auto-trava (C5, RF-04)', () => {
    it('TRAVAR (manual, 1 toque) leva de "ativa" para "travada"', () => {
      const resultado = sessionReducer(estadoEm('ativa'), { type: 'TRAVAR' });
      expect(resultado.status).toBe('travada');
    });

    it('AUTO_TRAVA_DISPARADA leva de "ativa" para "travada"', () => {
      const resultado = sessionReducer(estadoEm('ativa'), { type: 'AUTO_TRAVA_DISPARADA' });
      expect(resultado.status).toBe('travada');
    });

    it('DESTRAVAR_HOLD_COMPLETO leva de "travada" de volta para "ativa"', () => {
      const travada = sessionReducer(estadoEm('ativa'), { type: 'AUTO_TRAVA_DISPARADA' });
      const resultado = sessionReducer(travada, { type: 'DESTRAVAR_HOLD_COMPLETO' });
      expect(resultado.status).toBe('ativa');
    });
  });

  describe('auto-pausa (C6, RF-04)', () => {
    it('AUTO_PAUSA_DISPARADA leva de "ativa" para "pausada" (mesmo efeito de state que pausa manual)', () => {
      const resultado = sessionReducer(estadoEm('ativa'), { type: 'AUTO_PAUSA_DISPARADA' });
      expect(resultado.status).toBe('pausada');
    });

    it('distingue a origem: pausa manual tem origem "manual" e auto-pausa tem origem "auto"', () => {
      const manual = sessionReducer(estadoEm('ativa'), { type: 'PAUSAR' });
      const automatica = sessionReducer(estadoEm('ativa'), { type: 'AUTO_PAUSA_DISPARADA' });
      expect(manual.pauseOrigin).toBe('manual');
      expect(automatica.pauseOrigin).toBe('auto');
    });

    it('retomar após auto-pausa também funciona (retoma ao voltar a se mover)', () => {
      const pausadaAuto = sessionReducer(estadoEm('ativa'), { type: 'AUTO_PAUSA_DISPARADA' });
      const resultado = sessionReducer(pausadaAuto, { type: 'RETOMAR' });
      expect(resultado.status).toBe('ativa');
    });
  });

  describe('lembrete de pausa longa (C7) — pergunta, nunca encerra sozinho', () => {
    it('LEMBRETE_PAUSA_LONGA_DISPARADO ativa a flag sem mudar o status de "pausada"', () => {
      const resultado = sessionReducer(estadoEm('pausada'), {
        type: 'LEMBRETE_PAUSA_LONGA_DISPARADO',
      });
      expect(resultado.status).toBe('pausada');
      expect(resultado.lembretePausaLongaAtivo).toBe(true);
    });

    it('o lembrete nunca leva a "encerrando" nem "encerrada" por conta própria', () => {
      const resultado = sessionReducer(estadoEm('pausada'), {
        type: 'LEMBRETE_PAUSA_LONGA_DISPARADO',
      });
      expect(resultado.status).not.toBe('encerrando');
      expect(resultado.status).not.toBe('encerrada');
    });

    it('LEMBRETE_PAUSA_LONGA_DISPENSADO desliga a flag e mantém "pausada"', () => {
      const comLembrete = sessionReducer(estadoEm('pausada'), {
        type: 'LEMBRETE_PAUSA_LONGA_DISPARADO',
      });
      const resultado = sessionReducer(comLembrete, { type: 'LEMBRETE_PAUSA_LONGA_DISPENSADO' });
      expect(resultado.status).toBe('pausada');
      expect(resultado.lembretePausaLongaAtivo).toBe(false);
    });

    it('retomar limpa a flag do lembrete', () => {
      const comLembrete = sessionReducer(estadoEm('pausada'), {
        type: 'LEMBRETE_PAUSA_LONGA_DISPARADO',
      });
      const resultado = sessionReducer(comLembrete, { type: 'RETOMAR' });
      expect(resultado.status).toBe('ativa');
      expect(resultado.lembretePausaLongaAtivo).toBe(false);
    });

    it('não faz nada se disparado fora de "pausada" (ex.: "ativa")', () => {
      const estadoAtivo = estadoEm('ativa');
      const resultado = sessionReducer(estadoAtivo, { type: 'LEMBRETE_PAUSA_LONGA_DISPARADO' });
      expect(resultado).toBe(estadoAtivo);
    });
  });

  describe('"encerrada" é estado terminal', () => {
    it.each(todasAsAcoes)('a ação "$type" não muda o status a partir de "encerrada"', (acao) => {
      const estadoFinal = estadoEm('encerrada');
      const resultado = sessionReducer(estadoFinal, acao);
      expect(resultado.status).toBe('encerrada');
    });
  });

  describe('ações inválidas para o estado atual são no-op seguro', () => {
    it('PAUSAR quando já "pausada" não muda nada e não lança', () => {
      const estado = estadoEm('pausada');
      const resultado = sessionReducer(estado, { type: 'PAUSAR' });
      expect(resultado).toBe(estado);
    });

    it('RETOMAR quando já "ativa" não muda nada e não lança', () => {
      const estado = estadoEm('ativa');
      const resultado = sessionReducer(estado, { type: 'RETOMAR' });
      expect(resultado).toBe(estado);
    });

    it('DESTRAVAR_HOLD_COMPLETO quando não está "travada" não muda nada e não lança', () => {
      const estado = estadoEm('ativa');
      const resultado = sessionReducer(estado, { type: 'DESTRAVAR_HOLD_COMPLETO' });
      expect(resultado).toBe(estado);
    });

    it('ENCERRAR_HOLD_CANCELADO quando não está "encerrando" não muda nada e não lança', () => {
      const estado = estadoEm('ativa');
      const resultado = sessionReducer(estado, { type: 'ENCERRAR_HOLD_CANCELADO' });
      expect(resultado).toBe(estado);
    });

    it('AUTO_TRAVA_DISPARADA a partir de "pausada" não muda nada (só definido para "ativa")', () => {
      const estado = estadoEm('pausada');
      const resultado = sessionReducer(estado, { type: 'AUTO_TRAVA_DISPARADA' });
      expect(resultado).toBe(estado);
    });

    it('INICIAR quando já "ativa" não muda nada e não lança', () => {
      const estado = estadoEm('ativa');
      const resultado = sessionReducer(estado, { type: 'INICIAR' });
      expect(resultado).toBe(estado);
    });
  });

  describe('ciclo de vida completo (Iniciando → Ativa → Pausada → Travada → Encerrando → Encerrada)', () => {
    it('percorre a sequência completa de estados do plan §5', () => {
      let estado = createInitialSessionState();
      expect(estado.status).toBe('iniciando');

      estado = sessionReducer(estado, { type: 'INICIAR' });
      expect(estado.status).toBe('ativa');

      estado = sessionReducer(estado, { type: 'PAUSAR' });
      expect(estado.status).toBe('pausada');

      estado = sessionReducer(estado, { type: 'RETOMAR' });
      expect(estado.status).toBe('ativa');

      estado = sessionReducer(estado, { type: 'AUTO_TRAVA_DISPARADA' });
      expect(estado.status).toBe('travada');

      estado = sessionReducer(estado, { type: 'DESTRAVAR_HOLD_COMPLETO' });
      expect(estado.status).toBe('ativa');

      estado = sessionReducer(estado, { type: 'ENCERRAR_HOLD_INICIADO' });
      expect(estado.status).toBe('encerrando');

      estado = sessionReducer(estado, { type: 'ENCERRAR_HOLD_COMPLETO' });
      expect(estado.status).toBe('encerrada');
    });
  });
});
