import { DashboardView } from '@/components/dashboard/dashboard-view';
import { useIsDesktopLayout } from '@/hooks/use-is-desktop-layout';

export default function DashboardScreen() {
  const isDesktop = useIsDesktopLayout();
  return <DashboardView variant={isDesktop ? 'desktop' : 'mobile'} />;
}
