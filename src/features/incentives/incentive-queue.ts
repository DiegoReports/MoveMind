// T038 — reducer puro de recepção de incentivos (plan §2.1 janela de frescor ~5s, plan §6 fila
// de reprodução por timestamp). Mesmo espírito de `state-machine.ts`: sem side effects, sem
// timers reais — quem manda `PLAYBACK_FINISHED` (o hook de reprodução, T039) decide QUANDO um
// item terminou de tocar; este arquivo só decide qual é o próximo e se ele ainda está fresco.
import type { IncentiveType } from './incentive-types';

export const INCENTIVE_FRESHNESS_WINDOW_MS = 5_000;

/** Forma "achatada" de `IncentiveBroadcastPayload` do lado de quem RECEBE — sem `recipientId`
 * (é sempre o próprio usuário, não precisa carregar). */
export interface ReceivedIncentive {
  readonly incentiveId: string;
  readonly senderId: string;
  readonly type: IncentiveType;
  readonly soundId?: string;
  readonly url?: string;
  readonly sentAt: string;
}

export interface IncentiveQueueState {
  /** Incentivo tocando agora (ou prestes a tocar) — `null` quando não há nada em reprodução. */
  readonly current: ReceivedIncentive | null;
  /** Aguardando a vez, ordenados por `sentAt` (mais antigo primeiro). Invariante: vazio sempre
   * que `current` é `null` (não há "próximo" sem alguém tocando agora). */
  readonly pending: readonly ReceivedIncentive[];
  /** Conta TODOS os incentivos recebidos nesta sessão, inclusive os descartados por frescor —
   * é "quantos incentivos recebi", não "quantos toquei em áudio" (alimenta o contador de T042). */
  readonly totalReceivedThisSession: number;
  /** Últimos recebidos, mais recente primeiro, também inclusive os obsoletos — alimenta o feed
   * de T042. Limitado a `FEED_CAP` para não crescer sem limite numa sessão longa. */
  readonly feed: readonly ReceivedIncentive[];
}

export type IncentiveQueueAction =
  | { readonly type: 'RECEIVED'; readonly incentive: ReceivedIncentive; readonly now: number }
  | { readonly type: 'PLAYBACK_FINISHED'; readonly now: number };

const FEED_CAP = 50;

export function createInitialIncentiveQueueState(): IncentiveQueueState {
  return { current: null, pending: [], totalReceivedThisSession: 0, feed: [] };
}

function isFresh(incentive: ReceivedIncentive, now: number): boolean {
  return now - Date.parse(incentive.sentAt) <= INCENTIVE_FRESHNESS_WINDOW_MS;
}

function insertSortedBySentAt(
  pending: readonly ReceivedIncentive[],
  incentive: ReceivedIncentive,
): ReceivedIncentive[] {
  return [...pending, incentive].sort((a, b) => Date.parse(a.sentAt) - Date.parse(b.sentAt));
}

/** Percorre `pending` a partir do início, descartando quem já envelheceu além da janela de
 * frescor (pode ter esperado na fila tempo demais), até achar o primeiro ainda fresco. */
function promoteNextFresh(
  pending: readonly ReceivedIncentive[],
  now: number,
): { current: ReceivedIncentive | null; pending: readonly ReceivedIncentive[] } {
  for (let i = 0; i < pending.length; i += 1) {
    if (isFresh(pending[i], now)) {
      return { current: pending[i], pending: pending.slice(i + 1) };
    }
  }
  return { current: null, pending: [] };
}

export function incentiveQueueReducer(
  state: IncentiveQueueState,
  action: IncentiveQueueAction,
): IncentiveQueueState {
  switch (action.type) {
    case 'RECEIVED': {
      const { incentive, now } = action;
      const totalReceivedThisSession = state.totalReceivedThisSession + 1;
      const feed = [incentive, ...state.feed].slice(0, FEED_CAP);

      if (!isFresh(incentive, now)) {
        return { ...state, totalReceivedThisSession, feed };
      }
      if (state.current === null) {
        return { ...state, current: incentive, totalReceivedThisSession, feed };
      }
      return {
        ...state,
        pending: insertSortedBySentAt(state.pending, incentive),
        totalReceivedThisSession,
        feed,
      };
    }

    case 'PLAYBACK_FINISHED': {
      const { current, pending } = promoteNextFresh(state.pending, action.now);
      return { ...state, current, pending };
    }

    default:
      return state;
  }
}
