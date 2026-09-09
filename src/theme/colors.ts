/**
 * Cores dos dois temas (constitution §6).
 *
 * As 5 cores nomeadas de cada paleta ("Impulso" no Minimalista, "Ânimo" no Esportivo) vêm
 * literalmente da constituição e são mapeadas para as mesmas 5 chaves semânticas nos dois
 * temas, para que `Theme` tenha o formato exato em ambos (o `ThemeProvider` da T007 troca de
 * tema sem `if` por tema):
 *   - Minimalista: Primária→primary · Motivação→accent · Ao vivo→live · Fundo→background · Tinta→ink
 *   - Esportivo:   Musgo→primary    · Âmbar→accent     · Argila→live  · Papel→background   · Tinta→ink
 *     (a paleta Ânimo não nomeia uma cor "ao vivo" própria; Argila — a mais quente/vermelha
 *     das três — foi escolhida para `live` por ser a que melhor comunica urgência/"agora",
 *     coerente com indicadores de "ao vivo" em apps esportivos. Decisão desta camada de
 *     tokens, documentada aqui para revisão.)
 *
 * Todo o resto (onPrimary/onAccent/onLive/onDanger, surface, inkMuted, border, danger) **não**
 * vem do protótipo — são extrapolações necessárias para cobrir estados de UI comuns
 * (texto sobre botão, cartão elevado, texto secundário, divisor, erro) com contraste
 * acessível (constitution §6 exige acessibilidade nos dois temas). Cada extrapolação traz
 * o raciocínio de contraste ao lado.
 */

export type ThemeColors = {
  /** Cor de marca principal (CTAs primários, elementos de destaque de maior peso). */
  primary: string;
  /** Texto/ícone sobre `primary`. Extrapolação — escolhido para contraste AA+. */
  onPrimary: string;
  /** Cor de motivação/energia — reforço positivo, badges de conquista, streak. */
  accent: string;
  /** Texto/ícone sobre `accent`. Extrapolação — escolhido para contraste AA+. */
  onAccent: string;
  /** Cor de "ao vivo" — indicador de sessão em andamento, badge "treinando agora". */
  live: string;
  /** Texto/ícone sobre `live`. Extrapolação — escolhido para contraste AA+. */
  onLive: string;
  /** Fundo de tela. */
  background: string;
  /**
   * Fundo de cartões/elementos elevados sobre `background`. Extrapolação — não vem do
   * protótipo; cada tema deriva um tom que mantém contraste com `background` mas segue a
   * mesma família cromática (neutro claro no Minimalista, quase-branco quente no Esportivo).
   */
  surface: string;
  /** Cor de texto/ícone principal ("Tinta" da constituição). */
  ink: string;
  /**
   * Texto/ícone secundário (legendas, metadados, estados desabilitados). Extrapolação —
   * `ink` misturado em direção a `background`, mantém contraste mínimo ~4.5:1 em texto de
   * corpo sobre `background`/`surface`.
   */
  inkMuted: string;
  /**
   * Cor de borda/divisor. Extrapolação — sutil e neutra no Minimalista (linhas finas,
   * "espaço para respirar"); igual a `ink` no Esportivo (traço forte do neobrutalismo).
   */
  border: string;
  /**
   * Cor de erro/perigo (ex.: falha ao encerrar sessão, permissão negada). Extrapolação —
   * não reaproveita `live`/`accent` para não confundir semânticas diferentes; vermelho
   * distinto o bastante da paleta do tema para não ser lido como "ao vivo".
   */
  danger: string;
  /** Texto/ícone sobre `danger`. Extrapolação — escolhido para contraste AA+. */
  onDanger: string;
};

// Tema Minimalista — paleta "Impulso" (constitution §6, padrão do MVP).
export const impulsoColors: ThemeColors = {
  primary: '#1F3A5F', // Primária
  onPrimary: '#F7F8F8', // extrapolação: navy escuro → texto claro (mesmo tom do Fundo)
  accent: '#8FA22B', // Motivação
  onAccent: '#1B2124', // extrapolação: verde-oliva médio/claro → texto escuro (Tinta) lê melhor
  live: '#7C6BB0', // Ao vivo
  // extrapolação: branco puro (não o Fundo #F7F8F8, quase-idêntico) — checado por contraste:
  // #F7F8F8 sobre #7C6BB0 dá ~4.30:1 (abaixo do AA 4.5:1 para texto normal); #FFFFFF dá ~4.58:1.
  onLive: '#FFFFFF',
  background: '#F7F8F8', // Fundo
  surface: '#FFFFFF', // extrapolação: cartão branco puro sobre o Fundo quase-branco
  ink: '#1B2124', // Tinta
  inkMuted: '#5B6770', // extrapolação: Tinta clareada, texto secundário/legendas
  // extrapolação: linha fina neutra, discreta — de propósito baixo contraste contra
  // `background` (~1.2:1), coerente com "linhas finas" do Minimalista; é divisor decorativo,
  // não veículo de informação. Não usar `border` para outline de componente interativo que
  // precise de 3:1 (input, foco) — usar `ink` ou `primary` nesse caso.
  border: '#E1E4E6',
  danger: '#B3423A', // extrapolação: vermelho terroso, discreto, coerente com a paleta contida
  onDanger: '#F7F8F8', // extrapolação: texto claro sobre vermelho escuro
} as const;

// Tema Esportivo — paleta "Ânimo" (constitution §6).
export const animoColors: ThemeColors = {
  primary: '#3E6B4E', // Musgo
  onPrimary: '#F4EFE4', // extrapolação: verde escuro → texto claro (mesmo tom do Papel)
  accent: '#E7A93C', // Âmbar
  onAccent: '#23201A', // extrapolação: âmbar claro/vibrante → texto escuro (Tinta) lê melhor
  live: '#B4482F', // Argila (ver decisão de mapeamento no topo do arquivo)
  onLive: '#F4EFE4', // extrapolação: argila médio-escura → texto claro
  background: '#F4EFE4', // Papel
  surface: '#FFFFFF', // extrapolação: cartão branco puro, contraste forte típico do neobrutalismo
  ink: '#23201A', // Tinta
  inkMuted: '#5B5245', // extrapolação: Tinta clareada em direção ao Papel, texto secundário
  border: '#23201A', // extrapolação: mesma cor da Tinta — traço forte do neobrutalismo
  danger: '#D62828', // extrapolação: vermelho saturado, deliberadamente mais "puro"/frio que a
  // Argila (mais laranja/terrosa) para não ser confundido com o indicador `live`
  onDanger: '#FFFFFF', // extrapolação: texto claro sobre vermelho saturado
} as const;
