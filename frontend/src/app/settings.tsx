import { useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/app-text';
import { layout, radius, space, type Palette } from '@/constants/design-tokens';
import { usePrivacy } from '@/contexts/privacy-context';
import { useAppTheme } from '@/contexts/theme-context';
import { ICONS } from '@/components/ui/finance';
import type { ThemePreference } from '@/utils/theme-preference';

const THEME_OPTIONS: { value: ThemePreference; label: string }[] = [
  { value: 'system', label: 'Automático' },
  { value: 'light', label: 'Claro' },
  { value: 'dark', label: 'Escuro' },
];

const LINKS = [
  { label: 'Categorias', href: '/categories' },
  { label: 'Sobre o Finora', href: '/about' },
] as const;

export default function SettingsScreen() {
  const router = useRouter();
  const { hidden, setHidden } = usePrivacy();
  const { colors, preference, setPreference } = useAppTheme();
  const styles = makeStyles(colors);

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.content}>
        <AppText variant="title" accessibilityRole="header">Configurações</AppText>

        <View style={styles.group}>
          <View style={styles.setting}>
            <View style={styles.copy}>
              <AppText variant="bodyMedium">Tema</AppText>
              <AppText variant="label" tone="secondary">Automático segue o tema do aparelho.</AppText>
            </View>
          </View>
          <View style={styles.segmented} accessibilityRole="radiogroup">
            {THEME_OPTIONS.map((option) => {
              const selected = option.value === preference;
              return (
                <Pressable
                  key={option.value}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  onPress={() => setPreference(option.value)}
                  style={[styles.segment, selected && styles.segmentSelected]}
                >
                  <AppText variant={selected ? 'labelStrong' : 'label'} tone={selected ? 'default' : 'secondary'}>
                    {option.label}
                  </AppText>
                </Pressable>
              );
            })}
          </View>

          <View style={[styles.setting, styles.divider]}>
            <View style={styles.copy}>
              <AppText variant="bodyMedium">Ocultar valores</AppText>
              <AppText variant="label" tone="secondary">Esconde saldos e valores durante esta sessão.</AppText>
            </View>
            <Switch
              accessibilityLabel="Ocultar valores"
              value={hidden}
              onValueChange={setHidden}
              trackColor={{ true: colors.primary, false: colors.border }}
            />
          </View>
        </View>

        <View style={styles.group}>
          {LINKS.map((link, index) => (
            <Pressable
              key={link.href}
              accessibilityRole="link"
              onPress={() => router.push(link.href)}
              style={({ pressed }) => [styles.linkRow, index > 0 && styles.linkDivider, pressed && { opacity: 0.7 }]}
            >
              <AppText variant="bodyMedium">{link.label}</AppText>
              <SymbolView name={ICONS.next} size={18} tintColor={colors.textSecondary} />
            </Pressable>
          ))}
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          style={({ pressed }) => [styles.back, pressed && { opacity: 0.7 }]}
        >
          <AppText variant="labelStrong" tone="primary">Voltar</AppText>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

function makeStyles(colors: Palette) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    content: { width: '100%', maxWidth: 560, alignSelf: 'center', padding: layout.mobilePadding, paddingTop: space.page, gap: space.xxl },
    group: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: space.lg, gap: space.md },
    setting: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
    divider: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: space.lg, marginTop: space.sm },
    linkRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: layout.touchTarget },
    linkDivider: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: space.md },
    copy: { flex: 1, gap: 2 },
    segmented: { flexDirection: 'row', backgroundColor: colors.surfaceMuted, borderRadius: radius.md, padding: 3 },
    segment: { flex: 1, minHeight: 36, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm },
    segmentSelected: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
    back: { alignSelf: 'flex-start', minHeight: layout.touchTarget, justifyContent: 'center' },
  });
}
