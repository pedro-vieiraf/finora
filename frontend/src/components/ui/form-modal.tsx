import { useMemo, type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { InlineFeedback } from '@/components/feedback/inline-feedback';
import { AppText } from '@/components/ui/app-text';
import { ICONS, IconButton, PrimaryButton, SecondaryButton, icon, type IconName } from '@/components/ui/finance';
import { fontFamilies, layout, radius, space, typography, type Palette } from '@/constants/design-tokens';
import { useAppTheme } from '@/contexts/theme-context';
import { SymbolView } from 'expo-symbols';

/** Estilo de campo de texto do design system (também serve para `CurrencyInput`). */
export function useInputStyle() {
  const { colors } = useAppTheme();
  return useMemo(() => makeStyles(colors).input, [colors]);
}

export function FormInput(props: TextInputProps) {
  const { colors } = useAppTheme();
  const style = useInputStyle();
  return <TextInput placeholderTextColor={colors.textSecondary} {...props} style={[style, props.style]} />;
}

export function FormLabel({ children }: { children: string }) {
  return <AppText variant="labelStrong" style={{ marginBottom: space.sm }}>{children}</AppText>;
}

/** Texto de apoio logo abaixo de um campo. */
export function FormHint({ children, warning }: { children: ReactNode; warning?: boolean }) {
  const { colors } = useAppTheme();
  return (
    <AppText
      variant="label"
      tone="secondary"
      style={[{ marginTop: -space.sm, marginBottom: space.lg }, warning && { color: colors.debt }]}
    >
      {children}
    </AppText>
  );
}

const SELECTED_ICON = icon('checkmark.circle.fill', 'check_circle');
const UNSELECTED_ICON = icon('circle', 'radio_button_unchecked');

/** Lista de escolha única com detalhe por linha, como contas com saldo. */
export function OptionList<T extends string>({
  options,
  value,
  onChange,
  disabled,
}: {
  options: { value: T; label: string; detail?: string }[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
}) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <View style={styles.options}>
      {options.map((option, index) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ selected, disabled: !!disabled }}
            disabled={disabled}
            onPress={() => onChange(option.value)}
            style={({ pressed }) => [
              styles.option,
              index > 0 && styles.optionDivider,
              selected && { backgroundColor: colors.primarySoft },
              pressed && { opacity: 0.7 },
            ]}
          >
            <View style={styles.optionText}>
              <AppText variant="bodyMedium" numberOfLines={1}>{option.label}</AppText>
              {option.detail ? (
                <AppText variant="label" tone="secondary" numeric numberOfLines={1}>{option.detail}</AppText>
              ) : null}
            </View>
            <SymbolView
              name={selected ? SELECTED_ICON : UNSELECTED_ICON}
              size={20}
              tintColor={selected ? colors.primary : colors.textSecondary}
            />
          </Pressable>
        );
      })}
    </View>
  );
}

/** Bloco de aviso dentro do formulário, como regras de saldo. */
export function FormNote({ title, children }: { title?: string; children: ReactNode }) {
  const { colors } = useAppTheme();
  return (
    <View style={{ marginBottom: space.lg, padding: space.md, borderRadius: radius.md, backgroundColor: colors.surfaceMuted, gap: space.xs }}>
      {title ? <AppText variant="labelStrong">{title}</AppText> : null}
      <AppText variant="label" tone="secondary">{children}</AppText>
    </View>
  );
}

/** Formulário em janela: título, campos, erro e as ações Cancelar e confirmar. */
export function FormModal({
  visible,
  title,
  error,
  saving,
  submitLabel,
  submitIcon = ICONS.add,
  submitDisabled = false,
  cancelLabel = 'Cancelar',
  overlay,
  onSubmit,
  onClose,
  children,
}: {
  visible: boolean;
  title: string;
  error?: string;
  saving: boolean;
  /** Sem rótulo, o formulário é só leitura e não mostra o botão de confirmar. */
  submitLabel?: string;
  submitIcon?: IconName;
  /** Impede o envio além do estado de salvando (ex.: faltam dados carregados). */
  submitDisabled?: boolean;
  cancelLabel?: string;
  /** Diálogo embutido por cima do formulário. */
  overlay?: ReactNode;
  onSubmit: () => void;
  onClose: () => void;
  children: ReactNode;
}) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const close = () => {
    if (!saving) onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
      <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.card}>
          <View style={styles.header}>
            <AppText variant="heading" accessibilityRole="header">{title}</AppText>
            <IconButton name={ICONS.close} label="Fechar formulário" onPress={close} disabled={saving} />
          </View>
          <ScrollView style={styles.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {children}
            {error ? <InlineFeedback message={error} variant="error" style={styles.feedback} /> : null}
          </ScrollView>
          <View style={styles.actions}>
            <SecondaryButton label={cancelLabel} onPress={close} disabled={saving} />
            {submitLabel ? (
              <PrimaryButton
                label={saving ? 'Salvando' : submitLabel}
                iconName={submitIcon}
                onPress={onSubmit}
                disabled={saving || submitDisabled}
              />
            ) : null}
          </View>
        </View>
        {overlay}
      </KeyboardAvoidingView>
    </Modal>
  );
}

function makeStyles(colors: Palette) {
  return StyleSheet.create({
    overlay: { flex: 1, justifyContent: 'center', padding: layout.mobilePadding, backgroundColor: colors.overlay },
    card: {
      width: '100%',
      maxWidth: 460,
      alignSelf: 'center',
      backgroundColor: colors.surface,
      maxHeight: '92%',
      borderRadius: radius.lg,
      padding: space.xl,
    },
    body: { flexGrow: 0, flexShrink: 1 },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: space.lg,
      marginRight: -space.sm,
    },
    input: {
      minHeight: layout.touchTarget,
      marginBottom: space.lg,
      paddingHorizontal: space.md,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.background,
      color: colors.text,
      fontFamily: fontFamilies.regular,
      fontSize: typography.body.fontSize,
    },
    feedback: { marginBottom: space.md },
    options: { marginBottom: space.lg, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
    option: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, minHeight: layout.touchTarget },
    optionDivider: { borderTopWidth: 1, borderTopColor: colors.border },
    optionText: { flex: 1, minWidth: 0 },
    actions: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: space.sm, marginTop: space.sm },
  });
}
