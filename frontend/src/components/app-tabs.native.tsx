import { NativeTabs } from 'expo-router/native-tabs';

import { MOBILE_NAV_ITEMS } from '@/constants/mobile-navigation';
import { fontFamilies } from '@/constants/design-tokens';
import { useAppTheme } from '@/contexts/theme-context';

export default function AppTabs() {
  const { colors } = useAppTheme();

  return (
    <NativeTabs
      backgroundColor={colors.surface}
      tintColor={colors.primary}
      iconColor={{
        default: colors.textSecondary,
        selected: colors.primary,
      }}
      labelStyle={{
        default: {
          fontSize: 12,
          color: colors.textSecondary,
          fontFamily: fontFamilies.medium,
        },
        selected: {
          fontSize: 12,
          color: colors.primary,
          fontFamily: fontFamilies.semibold,
        },
      }}
      indicatorColor={colors.primarySoft}
      rippleColor={colors.primarySoft}
      labelVisibilityMode="labeled"
    >
      {MOBILE_NAV_ITEMS.map((item) => (
        <NativeTabs.Trigger key={item.route} name={item.route}>
          <NativeTabs.Trigger.Label>{item.label}</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf={item.sf} md={item.md} />
        </NativeTabs.Trigger>
      ))}
    </NativeTabs>
  );
}
