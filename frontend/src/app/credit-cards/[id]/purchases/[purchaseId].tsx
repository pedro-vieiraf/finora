import { PurchaseDetailsMobileView } from '@/components/credit-cards/purchase-details-mobile-view';
import { DesktopCreditCardPurchaseDetails } from '@/components/desktop/credit-cards/desktop-credit-card-purchase-details';
import { useIsDesktopLayout } from '@/hooks/use-is-desktop-layout';

export default function CreditCardPurchaseDetailsScreen() {
  const isDesktop = useIsDesktopLayout();
  return isDesktop ? <DesktopCreditCardPurchaseDetails /> : <PurchaseDetailsMobileView />;
}
