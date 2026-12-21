import type {
  AndroidSymbol,
  SFSymbol,
  SymbolViewProps,
} from 'expo-symbols';

export type MobileNavHref =
  | '/'
  | '/transactions'
  | '/accounts'
  | '/credit-cards'
  | '/recurrences';

export type MobileNavItem = {
  /** Nome da rota dentro de `(tabs)`. */
  route: string;
  href: MobileNavHref;
  label: string;
  icon: SymbolViewProps['name'];
  sf: { default: SFSymbol; selected: SFSymbol };
  md: { default: AndroidSymbol; selected: AndroidSymbol };
};

/**
 * Nomenclatura alinhada à sidebar desktop. Cartões fica na barra por ser uso
 * diário; Categorias, que é configuração, fica no menu do cabeçalho.
 * "Assinaturas" é o rótulo de interface; a rota `/recurrences` permanece.
 */
export const MOBILE_NAV_ITEMS = [
  {
    route: 'index',
    href: '/',
    label: 'Início',
    icon: { ios: 'house', android: 'home', web: 'home' },
    sf: { default: 'house', selected: 'house.fill' },
    md: { default: 'home', selected: 'home_filled' },
  },
  {
    route: 'transactions',
    href: '/transactions',
    label: 'Transações',
    icon: { ios: 'arrow.left.arrow.right', android: 'swap_horiz', web: 'swap_horiz' },
    sf: {
      default: 'arrow.left.arrow.right',
      selected: 'arrow.left.arrow.right',
    },
    md: { default: 'swap_horiz', selected: 'swap_horiz' },
  },
  {
    route: 'accounts',
    href: '/accounts',
    label: 'Contas',
    icon: {
      ios: 'building.columns',
      android: 'account_balance_wallet',
      web: 'account_balance_wallet',
    },
    sf: { default: 'building.columns', selected: 'building.columns.fill' },
    md: {
      default: 'account_balance_wallet',
      selected: 'account_balance_wallet',
    },
  },
  {
    route: 'credit-cards',
    href: '/credit-cards',
    label: 'Cartões',
    icon: {
      ios: 'creditcard',
      android: 'credit_card',
      web: 'credit_card',
    },
    sf: { default: 'creditcard', selected: 'creditcard.fill' },
    md: { default: 'credit_card', selected: 'credit_card' },
  },
  {
    route: 'recurrences',
    href: '/recurrences',
    label: 'Assinaturas',
    icon: {
      ios: 'arrow.triangle.2.circlepath',
      android: 'subscriptions',
      web: 'subscriptions',
    },
    sf: {
      default: 'arrow.triangle.2.circlepath',
      selected: 'arrow.triangle.2.circlepath',
    },
    md: { default: 'subscriptions', selected: 'subscriptions' },
  },
] as const satisfies readonly MobileNavItem[];

export function isActiveMobileNavPath(
  pathname: string,
  href: MobileNavHref,
) {
  if (href === '/') {
    return pathname === '/';
  }

  return pathname === href || pathname.startsWith(`${href}/`);
}
