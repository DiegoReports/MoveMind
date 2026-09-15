// T037 — tipos compartilhados de incentivo (plan §3.2/§4, constitution §3). Módulo leaf (zero
// imports próprios) para não criar dependência cruzada entre `features/session` (que precisa
// conhecer o formato do evento `incentive` para repassá-lo em `session-broadcast-service.ts`,
// T038) e `features/incentives` (que envia via `incentive-service.ts`, T037).
//
// Valores de `type` batem exatamente com o check constraint de `incentives.type`
// (supabase/migrations/20260904220523_init_schema.sql) — não inventar variações.
export type IncentiveType = 'bora' | 'som' | 'voz';

/** Payload jsonb da coluna `incentives.payload` — `null` pra #Bora!, `{soundId}` pra Som,
 * `{url}` pra Voz (ver `buildPayload` em `incentive-service.ts`). */
export type IncentivePayload = { soundId: string } | { url: string } | null;

/** O que `sendIncentive` (T037) recebe — payload FLAT por tipo, batendo com os call-sites reais
 * de #Bora!/Sons/Voz (T039–T041): `sendIncentive({sessionId, recipientId, type:'bora'})`, etc. */
export type SendIncentiveInput =
  | { readonly sessionId: string; readonly recipientId: string; readonly type: 'bora' }
  | {
      readonly sessionId: string;
      readonly recipientId: string;
      readonly type: 'som';
      readonly soundId: string;
    }
  | {
      readonly sessionId: string;
      readonly recipientId: string;
      readonly type: 'voz';
      readonly url: string;
    };

/** Forma NORMALIZADA do evento `incentive` que `session-broadcast-service.ts` (T038) expõe pro
 * resto do app — já achatada, pronta pra virar `ReceivedIncentive` (`incentive-queue.ts`).
 * `sentAt` é o timestamp de ENVIO (`incentives.created_at`, não de recepção) — é o que a janela
 * de frescor (T038, ~5s) compara contra `Date.now()` no momento em que o evento chega. */
export interface IncentiveBroadcastPayload {
  readonly incentiveId: string;
  readonly senderId: string;
  readonly recipientId: string;
  readonly type: IncentiveType;
  /** presente só quando `type === 'som'`. */
  readonly soundId?: string;
  /** presente só quando `type === 'voz'` — path no bucket `voice-incentives`, nunca signed URL
   * (bucket privado; quem toca gera a signed URL na hora — ver `voice-player.ts`, T041). */
  readonly url?: string;
  readonly sentAt: string;
}

/** Linha de `incentives` (colunas snake_case do Postgres) como chega dentro do payload do
 * trigger `public.broadcast_incentive` (`realtime.broadcast_changes`, migração
 * `20260915153000_realtime_authorization_session_channel.sql`) — `NEW` inteiro da linha. */
export interface IncentiveRow {
  readonly id: string;
  readonly session_id: string;
  readonly sender_id: string;
  readonly recipient_id: string;
  readonly type: IncentiveType;
  readonly payload: IncentivePayload;
  readonly created_at: string;
}

/** Envelope que `realtime.broadcast_changes` produz ("Broadcast from Database") — só o formato
 * de insert nos interessa aqui (`operation` sempre `'INSERT'` pro trigger de `incentives`). */
export interface IncentiveDatabaseBroadcastEnvelope {
  readonly record: IncentiveRow;
  readonly old_record: null;
  readonly operation: 'INSERT';
  readonly table: 'incentives';
  readonly schema: 'public';
}

/** Achata o envelope do "Broadcast from Database" pro formato normalizado que o resto do app
 * consome — isola quem escuta o canal (`session-broadcast-service.ts`) do formato específico
 * de `realtime.broadcast_changes`. */
export function toIncentiveBroadcastPayload(
  envelope: IncentiveDatabaseBroadcastEnvelope,
): IncentiveBroadcastPayload {
  const row = envelope.record;
  return {
    incentiveId: row.id,
    senderId: row.sender_id,
    recipientId: row.recipient_id,
    type: row.type,
    sentAt: row.created_at,
    ...(row.payload && 'soundId' in row.payload ? { soundId: row.payload.soundId } : {}),
    ...(row.payload && 'url' in row.payload ? { url: row.payload.url } : {}),
  };
}
