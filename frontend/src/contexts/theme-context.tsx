import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import {
  legacyColors,
  palettes,
  type ColorScheme,
  type LegacyColors,
  type Palette,
} from '@/constants/design-tokens';
import { useColorScheme } from '@/hooks/use-color-scheme';
import {
  readThemePreference,
  saveThemePreference,
} from '@/services/theme-preference-storage';
import {
  parseThemePreference,
  resolveColorScheme,
  type ThemePreference,
} from '@/utils/theme-preference';

type AppThemeValue = {
  scheme: ColorScheme;
  colors: Palette;
  preference: ThemePreference;
  setPreference: (preference: ThemePreference) => void;
};

const AppThemeContext = createContext<AppThemeValue | null>(null);

export function AppThemeProvider({ children }: { children: ReactNode }) {
  const systemScheme = useColorScheme();
  const [preference, setPreferenceState] = useState<ThemePreference>('system');

  useEffect(() => {
    let active = true;
    void readThemePreference().then((stored) => {
      if (active) setPreferenceState(parseThemePreference(stored));
    });
    return () => {
      active = false;
    };
  }, []);

  const setPreference = useCallback((next: ThemePreference) => {
    setPreferenceState(next);
    void saveThemePreference(next);
  }, []);

  const scheme = resolveColorScheme(preference, systemScheme);

  const value = useMemo<AppThemeValue>(
    () => ({ scheme, colors: palettes[scheme], preference, setPreference }),
    [preference, scheme, setPreference],
  );

  return <AppThemeContext value={value}>{children}</AppThemeContext>;
}

export function useAppTheme() {
  const context = useContext(AppThemeContext);
  if (!context) {
    throw new Error('useAppTheme must be used within an AppThemeProvider.');
  }
  return context;
}

/**
 * Estilos que dependem do tema, no formato antigo de cores. A fábrica deve
 * ser estável (declarada fora do componente).
 */
export function useLegacyThemedStyles<T>(factory: (colors: LegacyColors) => T) {
  const { colors } = useAppTheme();
  return useMemo(() => {
    const desktopColors = legacyColors(colors);
    return { styles: factory(desktopColors), desktopColors };
  }, [colors, factory]);
}
