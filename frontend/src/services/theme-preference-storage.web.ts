const KEY = 'finora-theme-preference';

export async function readThemePreference(): Promise<string | null> {
  try {
    return globalThis.localStorage?.getItem(KEY) ?? null;
  } catch {
    return null;
  }
}

export async function saveThemePreference(value: string): Promise<void> {
  try {
    globalThis.localStorage?.setItem(KEY, value);
  } catch {
    // Sem armazenamento, a escolha vale só para esta sessão.
  }
}
