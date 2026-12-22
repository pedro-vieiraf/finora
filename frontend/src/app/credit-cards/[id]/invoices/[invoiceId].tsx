import { InvoiceDetailsMobileView } from '@/components/credit-cards/invoice-details-mobile-view';
import { DesktopInvoiceDetails } from '@/components/desktop/credit-cards/desktop-invoice-details';
import { useIsDesktopLayout } from '@/hooks/use-is-desktop-layout';

export default function InvoiceDetailsScreen() {
  const isDesktop = useIsDesktopLayout();
  return isDesktop ? <DesktopInvoiceDetails /> : <InvoiceDetailsMobileView />;
}
