import { AccountsMobileView } from '@/components/accounts/accounts-mobile-view';
import { DesktopAccounts } from '@/components/desktop/accounts/desktop-accounts';
import { useIsDesktopLayout } from '@/hooks/use-is-desktop-layout';

export default function AccountsScreen() {
  const isDesktop = useIsDesktopLayout();
  return isDesktop ? <DesktopAccounts /> : <AccountsMobileView />;
}
