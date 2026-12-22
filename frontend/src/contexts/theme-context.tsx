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
  fontFamilies,
  legacyColors,
  palettes,
  type ColorScheme,
  type LegacyColors,
  type Palette,
} from '@/constants/design-tokens';
import { Fonts } from '@/constants/theme';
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
export function useLegacyThemedStyles<T extends object>(factory: (colors: LegacyColors) => T) {
  const { colors } = useAppTheme();
  return useMemo(() => {
    const desktopColors = legacyColors(colors);
    return { styles: applyAppTypography(factory(desktopColors)), desktopColors };
  }, [colors, factory]);
}

const LEGACY_FONTS = new Set<unknown>([Fonts.sans, undefined]);

function familyForWeight(weight: unknown) {
  const value = Number(weight === 'bold' ? 700 : weight === 'normal' || weight == null ? 400 : weight);
  if (value >= 700) return fontFamilies.bold;
  if (value >= 600) return fontFamilies.semibold;
  if (value >= 500) return fontFamilies.medium;
  return fontFamilies.regular;
}

/**
 * Aplica a tipografia do design system a estilos antigos: troca a fonte do
 * sistema pela Instrument Sans no peso certo (cada peso é uma família) e
 * garante o tamanho mínimo de 12 px.
 */
export function applyAppTypography<T extends object>(styles: T): T {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(styles)) {
    if (!value || typeof value !== 'object' || !('fontSize' in value || 'fontFamily' in value)) {
      result[key] = value;
      continue;
    }
    const style = { ...(value as Record<string, unknown>) };
    if (LEGACY_FONTS.has(style.fontFamily)) {
      style.fontFamily = familyForWeight(style.fontWeight);
      delete style.fontWeight;
    }
    if (typeof style.fontSize === 'number' && style.fontSize < 12) {
      style.fontSize = 12;
    }
    result[key] = style;
  }
  return result as T;
}
