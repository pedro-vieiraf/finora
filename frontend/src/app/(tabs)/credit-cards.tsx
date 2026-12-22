import { CreditCardsMobileView } from '@/components/credit-cards/credit-cards-mobile-view';
import { DesktopCreditCards } from '@/components/desktop/credit-cards/desktop-credit-cards';
import { useIsDesktopLayout } from '@/hooks/use-is-desktop-layout';

export default function CreditCardsScreen() {
  const isDesktop = useIsDesktopLayout();
  return isDesktop ? <DesktopCreditCards /> : <CreditCardsMobileView />;
}
