import type { Palette } from '@/constants/design-tokens';

export type FeedbackVariant = 'success' | 'error' | 'warning' | 'info';

export type FeedbackTone = 'primary' | 'warning' | 'danger';

type FeedbackPalette = {
  accent: string;
  background: string;
  icon: string;
};

/** Cores de aviso conforme o tema atual. */
export function feedbackPalettes(p: Palette): Record<FeedbackVariant, FeedbackPalette> {
  return {
    success: { accent: p.income, background: p.primarySoft, icon: '✓' },
    error: { accent: p.expense, background: p.surfaceMuted, icon: '!' },
    warning: { accent: p.debt, background: p.debtSoft, icon: '!' },
    info: { accent: p.textSecondary, background: p.surfaceMuted, icon: 'i' },
  };
}

export function confirmTones(p: Palette): Record<FeedbackTone, { accent: string; background: string }> {
  return {
    primary: { accent: p.primary, background: p.primarySoft },
    warning: { accent: p.debt, background: p.debtSoft },
    danger: { accent: p.expense, background: p.surfaceMuted },
  };
}
