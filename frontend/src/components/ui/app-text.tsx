import { Text, type TextProps } from 'react-native';

import {
  numericText,
  typography,
  type Palette,
  type TypographyVariant,
} from '@/constants/design-tokens';
import { useAppTheme } from '@/contexts/theme-context';

export type TextTone = 'default' | 'secondary' | 'primary' | 'income' | 'expense' | 'debt' | 'onPrimary';

const toneColor: Record<TextTone, keyof Palette> = {
  default: 'text',
  secondary: 'textSecondary',
  primary: 'primary',
  income: 'income',
  expense: 'expense',
  debt: 'debt',
  onPrimary: 'onPrimary',
};

type AppTextProps = TextProps & {
  variant?: TypographyVariant;
  tone?: TextTone;
  /** Números alinhados (valores, datas). */
  numeric?: boolean;
};

export function AppText({
  variant = 'body',
  tone = 'default',
  numeric = false,
  style,
  ...props
}: AppTextProps) {
  const { colors } = useAppTheme();

  return (
    <Text
      {...props}
      style={[
        typography[variant],
        { color: colors[toneColor[tone]] },
        numeric && numericText,
        style,
      ]}
    />
  );
}
