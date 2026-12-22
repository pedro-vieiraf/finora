import { CreditCardDetailsMobileView } from '@/components/credit-cards/credit-card-details-mobile-view';
import { DesktopCreditCardDetails } from '@/components/desktop/credit-cards/desktop-credit-card-details';
import { useIsDesktopLayout } from '@/hooks/use-is-desktop-layout';

export default function CreditCardDetailsScreen() {
  const isDesktop = useIsDesktopLayout();
  return isDesktop ? <DesktopCreditCardDetails /> : <CreditCardDetailsMobileView />;
}
