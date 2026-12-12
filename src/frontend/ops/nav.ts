import type { ShellNavItem } from '../components/app/shell-nav';

const LABELS: Record<string, string> = {
  '/blog': 'Blog',
  '/users': 'Usuários',
  '/subscriptions': 'Assinaturas',
  '/promocoes': 'Promoções',
  '/support': 'Suporte',
  '/glossario': 'Glossário',
  '/textos': 'Textos da numerologia',
  '/analise': 'Área do Analista',
};

export interface OpsNavItem {
  href: string;
  label: string;
}

/** Apenas telas prontas aparecem na navegação do painel (DEV-391). */
export const OPS_NAV_READY_HREFS = [
  '/blog',
  '/users',
  '/subscriptions',
  '/promocoes',
  '/support',
  '/glossario',
  '/textos',
  '/analise',
] as const;

export const OPS_NAV: OpsNavItem[] = OPS_NAV_READY_HREFS.map((href) => ({
  href,
  label: LABELS[href] ?? href,
}));

/** Item ativo: "/" só casa com a raiz; os demais casam com a rota e as subrotas (ficha `/users/:id`). */
export function isOpsNavActive(current: string, href: string): boolean {
  if (href === '/') return current === '/';
  return current === href || current.startsWith(`${href}/`);
}

export function buildOpsShellItems(current: string): ShellNavItem[] {
  return OPS_NAV.map((item) => ({
    id: item.href,
    label: item.label,
    href: item.href,
    active: isOpsNavActive(current, item.href),
  }));
}
