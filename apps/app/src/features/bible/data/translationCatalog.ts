import type { Translation } from '@glife/domain/bible';

export interface DownloadableTranslation {
  id: string;
  upstreamId: string;
  abbr: string;
  name: string;
  credit: string;
}

export const DOWNLOADABLE_TRANSLATIONS: readonly DownloadableTranslation[] = [
  { id: 'offline-bkj', upstreamId: 'online-bkj', abbr: 'BKJ', name: 'Bíblia King James Fiel 1611', credit: 'Bíblia King James Fiel 1611 · © BV Books · Texto: bkjfiel.com.br' },
  { id: 'offline-nvi', upstreamId: 'online-nvi', abbr: 'NVI', name: 'Nova Versão Internacional', credit: 'Nova Versão Internacional® · © Biblica, Inc. · Texto: ABíbliaDigital' },
  { id: 'offline-ntlh', upstreamId: 'online-ntlh', abbr: 'NTLH', name: 'Nova Tradução na Linguagem de Hoje', credit: 'Nova Tradução na Linguagem de Hoje · © Sociedade Bíblica do Brasil · Texto: bolls.life' },
];

export function downloadedTranslation(id: string): Translation | null {
  const t = DOWNLOADABLE_TRANSLATIONS.find((x) => x.id === id);
  return t ? { id: t.id, abbr: t.abbr, name: t.name, credit: t.credit, source: 'downloaded' } : null;
}
