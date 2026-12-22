import { StyleSheet, View } from 'react-native';

import { useAppTheme } from '@/contexts/theme-context';


const WARNING_THRESHOLD = 0.7;
const DANGER_THRESHOLD = 0.9;

type CreditCardUsageBarProps = {
  /** Proporção do limite comprometida, entre 0 e 1. */
  ratio: number;
  thickness?: number;
};

/**
 * Barra informativa de uso do limite do cartão.
 *
 * A proporção recebida já deve vir de `getUsageRatio`; nenhum cálculo
 * financeiro é feito aqui.
 */
export function CreditCardUsageBar({
  ratio,
  thickness = 6,
}: CreditCardUsageBarProps) {
  const { colors } = useAppTheme();
  const safeRatio = Number.isFinite(ratio)
    ? Math.min(1, Math.max(0, ratio))
    : 0;

  const color =
    safeRatio >= DANGER_THRESHOLD
      ? colors.expense
      : safeRatio >= WARNING_THRESHOLD
        ? colors.debt
        : colors.primary;

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel="Uso do limite do cartão"
      accessibilityValue={{
        min: 0,
        max: 100,
        now: Math.round(safeRatio * 100),
      }}
      style={[
        styles.track,
        { height: thickness, borderRadius: thickness / 2, backgroundColor: colors.border },
      ]}
    >
      <View
        style={[
          styles.fill,
          {
            width: `${safeRatio * 100}%` as `${number}%`,
            backgroundColor: color,
            borderRadius: thickness / 2,
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    width: '100%',
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
  },
});
