// T040 — catálogo de Sons (Frases + Efeitos, plan §3.2/constitution §3). Só os assets SEM risco
// de direito autoral entram aqui: `assets/sounds/` também tem `seven-nation-army.mp3` (riff do
// The White Stripes) e `we-are-the-champions-copia.mp3` (faixa da Queen) — ambos ficam DE FORA
// do catálogo até confirmação explícita de licença de uso comercial (tasks.md, T040: "🔒
// Depende... licença de uso comercial (Diego fornece)"). Não empacotar sem essa confirmação.
import type { AudioSource } from 'expo-audio';

export type SoundGroup = 'frase' | 'efeito';

export interface SoundCatalogEntry {
  readonly id: string;
  readonly label: string;
  readonly group: SoundGroup;
  readonly asset: AudioSource;
}

export const SOUND_CATALOG: readonly SoundCatalogEntry[] = [
  {
    id: 'aplausos',
    label: 'Aplausos',
    group: 'efeito',
    asset: require('@/assets/sounds/Aplausos.mp3'),
  },
  {
    id: 'assobio',
    label: 'Assobio',
    group: 'efeito',
    asset: require('@/assets/sounds/Assobio.mp3'),
  },
  {
    id: 'haja-coracao',
    label: 'Haja coração!',
    group: 'frase',
    asset: require('@/assets/sounds/haja-coracao.mp3'),
  },
  {
    id: 'que-isso-moreno',
    label: 'Que isso, moreno!',
    group: 'frase',
    asset: require('@/assets/sounds/que-isso-moreno.mp3'),
  },
] as const;

export function findSoundCatalogEntry(soundId: string): SoundCatalogEntry | undefined {
  return SOUND_CATALOG.find((entry) => entry.id === soundId);
}
