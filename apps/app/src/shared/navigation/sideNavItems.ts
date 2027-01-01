// Itens do menu lateral e qual deles está aceso em cada rota. TS puro (testado): os ícones ficam em SideNav.
export type NavKey = 'home' | 'agenda' | 'notes' | 'bible' | 'finance' | 'investments' | 'shopping' | 'diet' | 'gallery' | 'vault' | 'ai' | 'settings';

export interface NavItem {
  key: NavKey;
  label: string;
  href: string;
  /** main: abas · spaces: módulos · end: no pé do menu */
  group: 'main' | 'spaces' | 'end';
}

export const NAV_ITEMS: readonly NavItem[] = [
  { key: 'home', label: 'Início', href: '/', group: 'main' },
  { key: 'agenda', label: 'Agenda', href: '/agenda', group: 'main' },
  { key: 'notes', label: 'Notas', href: '/notas', group: 'main' },
  { key: 'bible', label: 'Bíblia', href: '/biblia', group: 'main' },
  { key: 'finance', label: 'Finanças', href: '/financas', group: 'spaces' },
  { key: 'investments', label: 'Investir', href: '/financas/investimentos', group: 'spaces' },
  { key: 'shopping', label: 'Compras', href: '/financas/compras', group: 'spaces' },
  { key: 'diet', label: 'Dieta', href: '/dieta', group: 'spaces' },
  { key: 'gallery', label: 'Galeria', href: '/galeria', group: 'spaces' },
  { key: 'vault', label: 'Senhas', href: '/senhas', group: 'spaces' },
  { key: 'ai', label: 'Glife IA', href: '/ia', group: 'end' },
  { key: 'settings', label: 'Ajustes', href: '/ajustes', group: 'end' },
];

const NOTES = ['notas', 'nota', 'pasta', 'pastas', 'tags', 'lixeira'];
const SETTINGS = ['ajustes', 'seguranca', 'trocar-senha'];

/** Rota atual (segmentos do Router) → item aceso. */
export function navKeyOf(segments: readonly string[]): NavKey {
  const [first, second] = segments.filter((s) => s !== '(tabs)' && s !== 'index');
  if (first === 'agenda') return 'agenda';
  if (first === 'biblia') return 'bible';
  if (first === 'dieta') return 'diet';
  if (first === 'galeria') return 'gallery';
  if (first === 'senhas') return 'vault';
  if (first === 'ia') return 'ai';
  if (first && NOTES.includes(first)) return 'notes';
  if (first && SETTINGS.includes(first)) return 'settings';
  if (first === 'financas') {
    if (second === 'ativos' || second?.startsWith('investimento')) return 'investments';
    return second === 'compras' || second === 'compra' ? 'shopping' : 'finance';
  }
  return 'home';
}
