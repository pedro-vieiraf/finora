import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  desktopColors,
  desktopFont,
  desktopLayout,
  desktopShadows,
} from '@/components/desktop/desktop-theme';
import { usePrivacy } from '@/contexts/privacy-context';
import { useIsDesktopLayout } from '@/hooks/use-is-desktop-layout';

export default function SettingsScreen() {
  const router = useRouter();
  const { hidden, setHidden } = usePrivacy();
  const isDesktop = useIsDesktopLayout();

  return (
    <SafeAreaView
      style={[styles.screen, isDesktop && styles.screenDesktop]}
      edges={['top', 'bottom']}
    >
      <View style={styles.card}>
        <Text style={styles.eyebrow}>Finora</Text>
        <Text style={styles.title}>Configurações</Text>
        <View style={styles.setting}>
          <View style={styles.settingCopy}>
            <Text style={styles.settingTitle}>Ocultar valores</Text>
            <Text style={styles.text}>Esconde saldos e valores durante esta sessão</Text>
          </View>
          <Switch accessibilityLabel="Ocultar valores" value={hidden} onValueChange={setHidden}
            trackColor={{ true: desktopColors.primary, false: desktopColors.borderStrong }} />
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={() => {
            if (router.canGoBack()) {
              router.back();
              return;
            }

            router.replace('/');
          }}
          style={({ pressed }) => [
            styles.button,
            pressed && styles.buttonPressed,
          ]}
        >
          <Text style={styles.buttonText}>Voltar</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  setting: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  settingCopy: { flex: 1 },
  settingTitle: { color: desktopColors.text, fontFamily: desktopFont, fontWeight: '600', fontSize: 16 },
  screen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: desktopColors.background,
  },
  screenDesktop: {
    padding: desktopLayout.pagePadding,
  },
  card: {
    width: '100%',
    maxWidth: 520,
    padding: 28,
    borderRadius: desktopLayout.radius,
    borderWidth: 1,
    borderColor: desktopColors.border,
    backgroundColor: desktopColors.surface,
    ...desktopShadows.card,
  },
  eyebrow: {
    color: desktopColors.primary,
    fontSize: 10,
    fontWeight: '700',
    fontFamily: desktopFont,
  },
  title: {
    marginTop: 8,
    color: desktopColors.text,
    fontSize: 26,
    fontWeight: '700',
    letterSpacing: -0.6,
    fontFamily: desktopFont,
  },
  text: {
    marginTop: 10,
    color: desktopColors.textSecondary,
    fontSize: 13,
    lineHeight: 20,
    fontFamily: desktopFont,
  },
  button: {
    alignSelf: 'flex-start',
    marginTop: 22,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 11,
    backgroundColor: desktopColors.primarySoft,
  },
  buttonPressed: {
    opacity: 0.72,
  },
  buttonText: {
    color: desktopColors.primary,
    fontSize: 12,
    fontWeight: '700',
    fontFamily: desktopFont,
  },
});
