import {
  DarkTheme,
  DefaultTheme,
  Stack,
  ThemeProvider,
} from 'expo-router';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';
import { InstrumentSans_400Regular } from '@expo-google-fonts/instrument-sans/400Regular';
import { InstrumentSans_500Medium } from '@expo-google-fonts/instrument-sans/500Medium';
import { InstrumentSans_600SemiBold } from '@expo-google-fonts/instrument-sans/600SemiBold';
import { InstrumentSans_700Bold } from '@expo-google-fonts/instrument-sans/700Bold';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { ApiAccessGate } from '@/components/api-access-gate';
import { DesktopShell } from '@/components/desktop/desktop-shell';
import { AccountsProvider } from '@/contexts/accounts-context';
import { CreditCardsProvider } from '@/contexts/credit-cards-context';
import { FeedbackProvider } from '@/contexts/feedback-context';
import { PrivacyProvider } from '@/contexts/privacy-context';
import { RecurrencesProvider } from '@/contexts/recurrences-context';
import { AppThemeProvider, useAppTheme } from '@/contexts/theme-context';
import { TransactionsProvider } from '@/contexts/transactions-context';
import { useIsDesktopLayout } from '@/hooks/use-is-desktop-layout';
import { registerWebFonts } from '@/utils/register-web-fonts';

SplashScreen.preventAutoHideAsync();
registerWebFonts();

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    InstrumentSans_400Regular,
    InstrumentSans_500Medium,
    InstrumentSans_600SemiBold,
    InstrumentSans_700Bold,
  });

  // A splash continua visível enquanto a fonte carrega. Se ela falhar, o app
  // segue com a fonte do sistema.
  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <AppThemeProvider>
      <ThemedRoot />
    </AppThemeProvider>
  );
}

function NavigationTheme({ children }: { children: ReactNode }) {
  const { scheme, colors } = useAppTheme();
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;

  return (
    <ThemeProvider
      value={{
        ...base,
        colors: {
          ...base.colors,
          primary: colors.primary,
          background: colors.background,
          card: colors.surface,
          text: colors.text,
          border: colors.border,
        },
      }}
    >
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      {children}
    </ThemeProvider>
  );
}

function ThemedRoot() {
  const isDesktop = useIsDesktopLayout();

  const stack = (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="settings" />
    </Stack>
  );

  return (
    <NavigationTheme>
      <PrivacyProvider>
        <FeedbackProvider>
          <AnimatedSplashOverlay />
          <ApiAccessGate>
            <AccountsProvider>
              <CreditCardsProvider>
                <TransactionsProvider>
                  <RecurrencesProvider>
                    {isDesktop ? (
                      <DesktopShell>{stack}</DesktopShell>
                    ) : (
                      stack
                    )}
                  </RecurrencesProvider>
                </TransactionsProvider>
              </CreditCardsProvider>
            </AccountsProvider>
          </ApiAccessGate>
        </FeedbackProvider>
      </PrivacyProvider>
    </NavigationTheme>
  );
}
