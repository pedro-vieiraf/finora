import { DesktopRecurrences } from '@/components/desktop/recurrences/desktop-recurrences';
import { RecurrencesMobileView } from '@/components/recurrences/recurrences-mobile-view';
import { useIsDesktopLayout } from '@/hooks/use-is-desktop-layout';

export default function RecurrencesScreen() {
  const isDesktop = useIsDesktopLayout();
  return isDesktop ? <DesktopRecurrences /> : <RecurrencesMobileView />;
}
