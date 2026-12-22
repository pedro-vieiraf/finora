import { useMemo } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/app-text';
import { layout, radius, space, type Palette } from '@/constants/design-tokens';
import { useAppTheme } from '@/contexts/theme-context';

export type SheetAction = { label: string; danger?: boolean; onPress: () => void };

/** Menu de ações que sobe da parte de baixo da tela. Some quando `title` é nulo. */
export function ActionSheet({
  title,
  actions,
  onClose,
}: {
  title: string | null;
  actions: SheetAction[];
  onClose: () => void;
}) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  return (
    <Modal visible={title !== null} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable accessibilityRole="button" accessibilityLabel="Fechar ações" style={StyleSheet.absoluteFill} onPress={onClose} />
        <SafeAreaView edges={['bottom']} style={styles.sheet}>
          <AppText variant="heading" numberOfLines={1} style={styles.title}>{title}</AppText>
          {actions.map((action, index) => (
            <Pressable
              key={action.label}
              accessibilityRole="button"
              onPress={action.onPress}
              style={({ pressed }) => [styles.option, index > 0 && styles.border, pressed && styles.pressed]}
            >
              <AppText variant="bodyMedium" tone={action.danger ? 'expense' : 'default'}>{action.label}</AppText>
            </Pressable>
          ))}
        </SafeAreaView>
      </View>
    </Modal>
  );
}

function makeStyles(colors: Palette) {
  return StyleSheet.create({
    overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.overlay },
    sheet: {
      backgroundColor: colors.surface,
      borderTopLeftRadius: radius.lg,
      borderTopRightRadius: radius.lg,
      paddingHorizontal: space.lg,
      paddingTop: space.lg,
      paddingBottom: space.sm,
    },
    title: { marginBottom: space.sm },
    option: { minHeight: layout.touchTarget + 8, justifyContent: 'center' },
    border: { borderTopWidth: 1, borderTopColor: colors.border },
    pressed: { opacity: 0.7 },
  });
}
