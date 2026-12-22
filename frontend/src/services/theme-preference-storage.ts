import * as SecureStore from 'expo-secure-store';

const KEY = 'finora-theme-preference';

/** Preferência de tema guardada no aparelho. Não é um dado sensível. */
export async function readThemePreference(): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(KEY);
  } catch {
    return null;
  }
}

export async function saveThemePreference(value: string): Promise<void> {
  try {
    await SecureStore.setItemAsync(KEY, value);
  } catch {
    // Sem armazenamento, a escolha vale só para esta sessão.
  }
}
