// T017 — máquina de estados da sessão do atleta (plan §5, spec §5/§6.1, constitution §4.6).
// Reducer puro e tipado: sem side effects, sem timers reais aqui (auto-trava/auto-pausa/lembrete
// de pausa longa são disparados de fora — T019/T022/T023 — como ações explícitas recebidas abaixo).

/** Valores exatos do `check constraint` da coluna `sessions.state` (ver migration 20260904220523). */
export type SessionStatus =
  'iniciando' | 'ativa' | 'pausada' | 'travada' | 'encerrando' | 'encerrada';

/** De onde veio a pausa atual — não afeta transições, só o payload (útil pra UI/telemetria). */
export type PauseOrigin = 'manual' | 'auto';

export interface SessionState {
  readonly status: SessionStatus;
  /**
   * Estado a que voltar ao cancelar um hold de encerramento ou ao destravar.
   * `null` quando não há hold em andamento nem trava ativa.
   */
  readonly previousStatus: SessionStatus | null;
  readonly pauseOrigin: PauseOrigin | null;
  /**
   * Lembrete de pausa longa (spec C7): "pergunta se quer encerrar, nunca encerra sozinho".
   * É modelado como flag auxiliar — não como transição de `status` — porque a regra explícita
   * é que ele nunca deve, por si só, mover a sessão para `encerrando`/`encerrada`; quem decide
   * é sempre uma ação humana (retomar, ou o fluxo normal de hold-to-end).
   */
  readonly lembretePausaLongaAtivo: boolean;
}

export type SessionAction =
  | { type: 'INICIAR' }
  | { type: 'PAUSAR' }
  | { type: 'RETOMAR' }
  | { type: 'AUTO_PAUSA_DISPARADA' }
  | { type: 'TRAVAR' }
  | { type: 'AUTO_TRAVA_DISPARADA' }
  | { type: 'DESTRAVAR_HOLD_COMPLETO' }
  | { type: 'ENCERRAR_HOLD_INICIADO' }
  | { type: 'ENCERRAR_HOLD_CANCELADO' }
  | { type: 'ENCERRAR_HOLD_COMPLETO' }
  | { type: 'LEMBRETE_PAUSA_LONGA_DISPARADO' }
  | { type: 'LEMBRETE_PAUSA_LONGA_DISPENSADO' };

export function createInitialSessionState(): SessionState {
  return {
    status: 'iniciando',
    previousStatus: null,
    pauseOrigin: null,
    lembretePausaLongaAtivo: false,
  };
}

export function sessionReducer(state: SessionState, action: SessionAction): SessionState {
  // Estado terminal: nenhuma ação depois de "encerrada" muda o estado.
  if (state.status === 'encerrada') {
    return state;
  }

  switch (action.type) {
    case 'INICIAR':
      if (state.status !== 'iniciando') return state;
      return { ...state, status: 'ativa', previousStatus: null };

    case 'PAUSAR':
      if (state.status !== 'ativa') return state;
      return { ...state, status: 'pausada', pauseOrigin: 'manual' };

    case 'RETOMAR':
      if (state.status !== 'pausada') return state;
      return {
        ...state,
        status: 'ativa',
        pauseOrigin: null,
        lembretePausaLongaAtivo: false,
      };

    case 'AUTO_PAUSA_DISPARADA':
      if (state.status !== 'ativa') return state;
      return { ...state, status: 'pausada', pauseOrigin: 'auto' };

    case 'TRAVAR':
    case 'AUTO_TRAVA_DISPARADA':
      if (state.status !== 'ativa') return state;
      return { ...state, status: 'travada', previousStatus: state.status };

    case 'DESTRAVAR_HOLD_COMPLETO':
      if (state.status !== 'travada') return state;
      return { ...state, status: state.previousStatus ?? 'ativa', previousStatus: null };

    case 'ENCERRAR_HOLD_INICIADO':
      if (state.status !== 'ativa' && state.status !== 'pausada') return state;
      return { ...state, status: 'encerrando', previousStatus: state.status };

    case 'ENCERRAR_HOLD_CANCELADO':
      if (state.status !== 'encerrando') return state;
      return { ...state, status: state.previousStatus ?? 'ativa', previousStatus: null };

    case 'ENCERRAR_HOLD_COMPLETO':
      if (state.status !== 'encerrando') return state;
      return { ...state, status: 'encerrada', previousStatus: null };

    case 'LEMBRETE_PAUSA_LONGA_DISPARADO':
      if (state.status !== 'pausada') return state;
      return { ...state, lembretePausaLongaAtivo: true };

    case 'LEMBRETE_PAUSA_LONGA_DISPENSADO':
      if (!state.lembretePausaLongaAtivo) return state;
      return { ...state, lembretePausaLongaAtivo: false };

    default:
      return state;
  }
}
