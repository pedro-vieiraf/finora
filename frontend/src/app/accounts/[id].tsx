import { AccountDetailsMobileView } from '@/components/accounts/account-details-mobile-view';
import { DesktopAccountDetails } from '@/components/desktop/accounts/desktop-account-details';
import { useIsDesktopLayout } from '@/hooks/use-is-desktop-layout';

export default function AccountDetailsScreen() {
  const isDesktop = useIsDesktopLayout();
  return isDesktop ? <DesktopAccountDetails /> : <AccountDetailsMobileView />;
}
