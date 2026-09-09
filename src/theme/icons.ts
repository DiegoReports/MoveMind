import type { ThemeId } from './theme-id';

/**
 * Ícones — GAP CONHECIDO E PENDENTE.
 *
 * Constitution §6 exige "ícones próprios" por tema (o Esportivo em especial: "ícones
 * próprios" citado explicitamente), extraídos do export dos protótipos. **Nenhum asset de
 * ícone existe neste repo ainda** — nem um set para o Minimalista, nem o do Esportivo — então
 * esta camada de tokens define só o **contrato de tipo** que as telas vão usar para pedir um
 * ícone por nome semântico. A resolução real (nome semântico → asset/SVG/componente, por
 * tema) fica pendente para quando os ícones forem extraídos dos protótipos; é trabalho de uma
 * tarefa própria (provável T007+), não desta (T006).
 *
 * `IconName` é um ponto de partida **não-exaustivo**, derivado do glossário (constitution §3)
 * e das 13 telas em escopo (constitution §11) — não invente ícones fora desse vocabulário sem
 * necessidade; estenda a união conforme as telas forem implementadas.
 */
export type IconName =
  // navegação (abas)
  | 'home'
  | 'activities'
  | 'friends'
  | 'profile'
  | 'settings'
  // sessão ao vivo / segurança
  | 'play'
  | 'pause'
  | 'lock'
  | 'unlock'
  | 'stop'
  | 'live'
  // incentivo
  | 'mic'
  | 'sound-effect'
  | 'bora'
  // domínio
  | 'streak'
  | 'location'
  | 'heart-rate'
  | 'add-friend'
  | 'notification'
  // utilitário
  | 'chevron-left'
  | 'chevron-right'
  | 'close'
  | 'check';

/** Referência a um ícone por nome semântico + tamanho opcional (override do `defaultSize`). */
export type IconToken = {
  name: IconName;
  size?: number;
};

/**
 * Metadados do sistema de ícones do tema (não a resolução em si — ver aviso acima).
 * `style` deixa explícito que Minimalista e Esportivo usam sets de ícones **distintos**
 * (constitution §6: "nunca misture elementos entre os temas"), mesmo antes de os assets
 * existirem.
 */
export type ThemeIconMeta = {
  style: ThemeId;
  defaultSize: number;
};
