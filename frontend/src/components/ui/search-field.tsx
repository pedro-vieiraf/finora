import { SymbolView } from 'expo-symbols';
import { useMemo } from 'react';
import { Pressable, StyleSheet, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { ICONS, IconButton } from '@/components/ui/finance';
import { fontFamilies, layout, radius, space, typography, type Palette } from '@/constants/design-tokens';
import { useAppTheme } from '@/contexts/theme-context';

/** Campo de busca com lupa e botão de limpar. */
export function SearchField({
  value,
  onChange,
  placeholder,
  label,
  style,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  label: string;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <View style={[styles.search, style]}>
      <SymbolView name={ICONS.search} size={18} tintColor={colors.textSecondary} />
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={colors.textSecondary}
        style={styles.input}
        returnKeyType="search"
        autoCapitalize="none"
        accessibilityLabel={label}
      />
      {value.length > 0 ? <IconButton name={ICONS.close} label="Limpar busca" onPress={() => onChange('')} /> : null}
    </View>
  );
}

/** Filtros de escolha única, como Todas, Ativas e Inativas. */
export function FilterChips<T extends string>({
  options,
  value,
  onChange,
  style,
}: {
  options: { label: string; value: T }[];
  value: T;
  onChange: (value: T) => void;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <View style={[styles.chips, style]}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => onChange(option.value)}
            style={[styles.chip, selected && styles.chipSelected]}
          >
            <AppText variant="labelStrong" tone={selected ? 'onPrimary' : 'secondary'}>{option.label}</AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

function makeStyles(colors: Palette) {
  return StyleSheet.create({
    search: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
      minHeight: layout.touchTarget,
      paddingLeft: space.md,
      paddingRight: space.xs,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    input: {
      flex: 1,
      minHeight: layout.touchTarget,
      color: colors.text,
      fontFamily: fontFamilies.regular,
      fontSize: typography.body.fontSize,
    },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
    chip: {
      minHeight: 36,
      justifyContent: 'center',
      alignItems: 'center',
      paddingHorizontal: space.md + 2,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    chipSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  });
}
