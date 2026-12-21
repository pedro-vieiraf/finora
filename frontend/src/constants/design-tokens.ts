import type { TextStyle } from 'react-native';

/**
 * Design system do Finora.
 *
 * Fonte única de cores, tipografia, raios e espaçamentos para mobile e
 * desktop. As telas migradas leem a paleta pelo `useAppTheme()`, que troca
 * entre o tema claro e o escuro.
 */

export type ColorScheme = 'light' | 'dark';

export type Palette = {
  /** Fundo da tela. */
  background: string;
  /** Superfícies (listas, painéis). */
  surface: string;
  /** Fundo discreto de ícones e controles secundários. */
  surfaceMuted: string;
  /** Navegação lateral do desktop. */
  sidebar: string;
  text: string;
  textSecondary: string;
  border: string;
  primary: string;
  primarySoft: string;
  /** Texto e ícones sobre `primary`. */
  onPrimary: string;
  income: string;
  expense: string;
  /** Dívida de cartão e faturas: não é receita nem gasto do dia. */
  debt: string;
  debtSoft: string;
  overlay: string;
};

export const palettes: Record<ColorScheme, Palette> = {
  light: {
    background: '#F6F5F1',
    surface: '#FFFFFF',
    surfaceMuted: '#EFEEE9',
    sidebar: '#F6F5F1',
    text: '#1D2420',
    textSecondary: '#5B655F',
    border: '#E3E3DC',
    primary: '#1F5B45',
    primarySoft: '#E3EDE7',
    onPrimary: '#FFFFFF',
    income: '#1E7A4C',
    expense: '#A8432F',
    debt: '#8A5A12',
    debtSoft: '#F5ECDD',
    overlay: 'rgba(20, 32, 26, 0.28)',
  },
  dark: {
    background: '#1A1E1C',
    surface: '#232826',
    surfaceMuted: '#2C3330',
    sidebar: '#1A1E1C',
    text: '#ECEFEC',
    textSecondary: '#9BA59F',
    border: '#323936',
    primary: '#7CC4A0',
    primarySoft: '#2A3A33',
    onPrimary: '#10251B',
    income: '#7CC4A0',
    expense: '#E8907E',
    debt: '#E3B465',
    debtSoft: '#3A3224',
    overlay: 'rgba(0, 0, 0, 0.5)',
  },
};

/**
 * Instrument Sans, carregada pelo `expo-font` no layout raiz. Cada peso é uma
 * família própria: no Android, combinar `fontFamily` customizada com
 * `fontWeight` pode cair na fonte do sistema.
 */
export const fontFamilies = {
  regular: 'InstrumentSans_400Regular',
  medium: 'InstrumentSans_500Medium',
  semibold: 'InstrumentSans_600SemiBold',
  bold: 'InstrumentSans_700Bold',
} as const;

const numeric: TextStyle = { fontVariant: ['tabular-nums'] };

/** Escala tipográfica. Nada abaixo de 12 px. */
export const typography = {
  display: { fontFamily: fontFamilies.semibold, fontSize: 40, lineHeight: 46, letterSpacing: -1.2 },
  title: { fontFamily: fontFamilies.semibold, fontSize: 28, lineHeight: 34, letterSpacing: -0.6 },
  amount: { fontFamily: fontFamilies.semibold, fontSize: 22, lineHeight: 28, letterSpacing: -0.3 },
  heading: { fontFamily: fontFamilies.semibold, fontSize: 17, lineHeight: 22 },
  body: { fontFamily: fontFamilies.regular, fontSize: 15, lineHeight: 21 },
  bodyMedium: { fontFamily: fontFamilies.medium, fontSize: 15, lineHeight: 21 },
  bodyStrong: { fontFamily: fontFamilies.semibold, fontSize: 15, lineHeight: 21 },
  label: { fontFamily: fontFamilies.regular, fontSize: 13, lineHeight: 18 },
  labelStrong: { fontFamily: fontFamilies.semibold, fontSize: 13, lineHeight: 18 },
  caption: { fontFamily: fontFamilies.medium, fontSize: 12, lineHeight: 16 },
} satisfies Record<string, TextStyle>;

export type TypographyVariant = keyof typeof typography;

export const numericText = numeric;

export const radius = {
  sm: 8,
  md: 10,
  lg: 14,
} as const;

export const space = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  section: 28,
  page: 40,
} as const;

export const layout = {
  touchTarget: 44,
  mobilePadding: 20,
  desktopPadding: 40,
  desktopMaxWidth: 1240,
} as const;

/**
 * Paleta no formato antigo (`desktopColors`/`mobileColors`), derivada do tema
 * atual. Serve para telas ainda não migradas seguirem o tema claro e escuro.
 */
export function legacyColors(p: Palette) {
  return {
    background: p.background,
    surface: p.surface,
    surfaceMuted: p.surfaceMuted,
    primary: p.primary,
    primarySoft: p.primarySoft,
    primaryStrong: p.primary,
    onPrimary: p.onPrimary,
    text: p.text,
    textSecondary: p.textSecondary,
    textMuted: p.textSecondary,
    border: p.border,
    borderStrong: p.border,
    income: p.income,
    incomeSoft: p.primarySoft,
    expense: p.expense,
    expenseSoft: p.surfaceMuted,
    transfer: p.text,
    transferSoft: p.surfaceMuted,
    warning: p.debt,
    warningSoft: p.debtSoft,
    shadow: '#000000',
    overlay: p.overlay,
  };
}

export type LegacyColors = ReturnType<typeof legacyColors>;
