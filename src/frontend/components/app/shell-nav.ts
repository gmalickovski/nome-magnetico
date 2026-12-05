/** Contrato compartilhado dos itens de navegação do casco (/app e admin). */

export type ShellIconSet = 'app' | 'ops';

export interface ShellNavItem {
  id: string;
  label: string;
  href: string;
  active: boolean;
  disabled?: boolean;
  disabledHint?: string;
}
