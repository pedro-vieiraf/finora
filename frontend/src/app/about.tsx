import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/app-text';
import { ICONS, IconButton } from '@/components/ui/finance';
import { layout, space, type Palette } from '@/constants/design-tokens';
import { useAppTheme } from '@/contexts/theme-context';

export default function AboutScreen() {
  const router = useRouter();
  const { colors } = useAppTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <View style={styles.content}>
        <View style={styles.top}>
          <IconButton
            name={ICONS.previous}
            label="Voltar"
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          />
        </View>
        <AppText variant="title" accessibilityRole="header">Sobre o Finora</AppText>
        <AppText tone="secondary" style={styles.text}>
          O Finora reúne suas contas, cartões e despesas fixas em um só lugar. Você pode registrar movimentações à mão e acompanhar
          as contas conectadas pelo Open Finance.
        </AppText>
      </View>
    </SafeAreaView>
  );
}

function makeStyles(colors: Palette) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    content: { width: '100%', maxWidth: 560, alignSelf: 'center', padding: layout.mobilePadding },
    top: { marginLeft: -space.sm, marginBottom: space.md },
    text: { marginTop: space.md },
  });
}
