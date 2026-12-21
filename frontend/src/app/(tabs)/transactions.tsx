import { DesktopTransactions } from '@/components/desktop/transactions/desktop-transactions';
import { TransactionsMobileView } from '@/components/transactions/transactions-mobile-view';
import { useIsDesktopLayout } from '@/hooks/use-is-desktop-layout';

export default function TransactionsScreen() {
  const isDesktop = useIsDesktopLayout();
  return isDesktop ? <DesktopTransactions /> : <TransactionsMobileView />;
}
