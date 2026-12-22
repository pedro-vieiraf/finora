import { CategoriesMobileView } from '@/components/categories/categories-mobile-view';
import { DesktopCategories } from '@/components/desktop/categories/desktop-categories';
import { useIsDesktopLayout } from '@/hooks/use-is-desktop-layout';

export default function CategoriesScreen() {
  const isDesktop = useIsDesktopLayout();
  return isDesktop ? <DesktopCategories /> : <CategoriesMobileView />;
}
