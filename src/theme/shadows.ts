/**
 * Sombras — só os *valores* (offset, cor, opacidade, raio de blur, elevation Android).
 *
 * O componente reutilizável de "sombra dura" do Esportivo (constitution §6: "sombras duras
 * não mapeiam 1:1 no nativo") é escopo da **T008**, não desta tarefa — aqui só os tokens que
 * esse componente (e o `shadow-soft` do Minimalista, via `shadowColor`/`shadowOffset`/
 * `shadowOpacity`/`shadowRadius`/`elevation` do RN) vão consumir.
 */
export type ShadowKey = 'sm' | 'md' | 'lg';

export type ShadowToken = {
  offsetX: number;
  offsetY: number;
  /** Cor da sombra (theme-aware — usa `ink` do próprio tema, não um cinza hard-coded). */
  color: string;
  opacity: number;
  /** Raio de blur. `0` = borda dura, sem desfoque (Esportivo). */
  radius: number;
  /** Aproximação para Android (`elevation` não tem offset/blur próprios). */
  elevation: number;
};

export type ThemeShadows = Record<ShadowKey, ShadowToken>;

// Minimalista: sombra suave e discreta (linhas finas, "espaço para respirar") — blur real,
// opacidade baixa, cor = `ink` do tema (constitution: cores vêm do token, nunca cinza solto).
export const impulsoShadows: ThemeShadows = {
  sm: { offsetX: 0, offsetY: 1, color: '#1B2124', opacity: 0.06, radius: 2, elevation: 1 },
  md: { offsetX: 0, offsetY: 2, color: '#1B2124', opacity: 0.08, radius: 6, elevation: 3 },
  lg: { offsetX: 0, offsetY: 4, color: '#1B2124', opacity: 0.1, radius: 12, elevation: 6 },
} as const;

// Esportivo: sombra "dura" — offset sólido sem blur (`radius: 0`), opacidade 100%, cor =
// `ink` do tema. É a matéria-prima do componente de sombra dura da T008 (tipicamente
// implementado como um bloco sólido deslocado atrás do elemento, não via `shadow*` do RN,
// que não reproduz esse efeito de forma consistente entre iOS/Android).
export const animoShadows: ThemeShadows = {
  sm: { offsetX: 2, offsetY: 2, color: '#23201A', opacity: 1, radius: 0, elevation: 2 },
  md: { offsetX: 4, offsetY: 4, color: '#23201A', opacity: 1, radius: 0, elevation: 4 },
  lg: { offsetX: 6, offsetY: 6, color: '#23201A', opacity: 1, radius: 0, elevation: 6 },
} as const;
