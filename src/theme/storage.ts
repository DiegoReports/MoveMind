import AsyncStorage from '@react-native-async-storage/async-storage';

import type { ThemeId } from './theme-id';
import { themes } from './tokens';

const STORAGE_KEY = '@movemind/theme-id';

function isThemeId(value: string): value is ThemeId {
  return value in themes;
}

/** Lê a preferência de tema persistida. `null` se nunca escolhida ou valor inválido/corrompido. */
export async function getPersistedThemeId(): Promise<ThemeId | null> {
  try {
    const stored = await AsyncStorage.getItem(STORAGE_KEY);
    return stored !== null && isThemeId(stored) ? stored : null;
  } catch {
    // Storage indisponível (ex.: modo privado no web) — segue sem preferência persistida.
    return null;
  }
}

export async function setPersistedThemeId(themeId: ThemeId): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, themeId);
  } catch {
    // Best-effort: a troca de tema em runtime já aconteceu; só a persistência falhou.
  }
}
