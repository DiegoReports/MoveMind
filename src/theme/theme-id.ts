/**
 * Identificador dos dois temas do design system (constitution §6).
 * Único lugar onde esse union é declarado — outros arquivos de tokens importam daqui
 * para evitar duplicar o literal e permitir que o `ThemeProvider` (T007) troque entre os
 * dois sem checagem condicional.
 */
export type ThemeId = 'minimalista' | 'esportivo';
