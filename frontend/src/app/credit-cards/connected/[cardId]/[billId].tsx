import { ConnectedBillView } from '@/components/credit-cards/connected-bill-view';
import { useIsDesktopLayout } from '@/hooks/use-is-desktop-layout';

export default function ConnectedBillScreen() {
  const isDesktop = useIsDesktopLayout();
  return <ConnectedBillView desktop={isDesktop} />;
}
