// Nomes dos toques que o widget resolve sem abrir o app (os outros abrem uma tela).
export const ACT = 'GLIFE_ACT';
export const TOGGLE_MONEY = 'GLIFE_TOGGLE_MONEY';
/** Endereço da janela de escrita sobre a tela inicial; o mesmo de `plugins/withQuickWindow.js` (há teste). */
export const QUICK_SCHEME = 'glife-rapido';
export const QUICK_COMPONENT = 'GlifeQuickWindow';
export type QuickKind = 'compra' | 'captura';
export const isQuickKind = (v: unknown): v is QuickKind => v === 'compra' || v === 'captura';
