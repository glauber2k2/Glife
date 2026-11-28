// Chave do estabelecimento (para aprender a categoria) e nome legível a partir do texto que o banco manda.
import { MERCHANT_KEY_MAX } from './model.ts';

/** Prefixos de adquirente/carteira em que o nome do lugar vem DEPOIS do `*`. */
const PREFIX_THEN_NAME = new Set(['IFD', 'MP', 'PG', 'EBN', 'HTM', 'PAYPAL', 'SUMUP', 'STONE', 'CIELO', 'EC']);
/** Marcas em que o que vem antes do `*` já é o nome (o resto é detalhe da loja/viagem). */
const NAME_THEN_DETAIL = new Set(['UBER', 'MAGALU', 'AMAZON', 'GOOGLE', 'APPLE', 'MERCADOLIVRE', 'SHOPEE', 'NETFLIX', 'SPOTIFY', '99', 'RAPPI']);

const PIX = /^PIX\s+(ENVIADO|RECEBIDO|TRANSF(ERENCIA)?|QRS?)\b/;

const plain = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();

function clean(s: string) {
  return s
    .replace(/\bPARC(ELA)?\s*\d{1,3}\s*\/\s*\d{1,3}\b/g, ' ')
    .replace(/\b[A-Z0-9-]+(\.[A-Z0-9-]+)*\.(COM|NET|ORG|BR|IO|APP)(\.BR)?\b/g, (d) => d.split('.')[0]!)
    .replace(/\b\d{3,}\b/g, ' ')
    .replace(/[^A-Z0-9*&' ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Chave normalizada do estabelecimento: maiúsculas, sem acento, sem números de loja/parcela. Pix usa a outra parte. */
export function merchantKey(raw: string, counterpart?: string | null): string {
  const up = plain(raw).trim();
  let key: string;
  if (PIX.test(up) && counterpart?.trim()) {
    key = clean(plain(counterpart));
  } else {
    const star = up.indexOf('*');
    if (star > 0) {
      const head = up.slice(0, star).trim();
      const tail = up.slice(star + 1).trim();
      if (NAME_THEN_DETAIL.has(head)) key = head;
      else if (PREFIX_THEN_NAME.has(head)) key = clean(tail);
      else key = `${head}*${clean(tail)}`.replace(/\s+/g, '');
    } else {
      key = clean(up);
    }
  }
  if (!key) key = up.replace(/\s+/g, ' ');
  return key.slice(0, MERCHANT_KEY_MAX);
}

const title = (s: string) => s.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase());

/** Nome legível para a descrição sugerida ("UBER *TRIP…" vira "Uber"; Pix vira "Pix para/de <nome>"). */
export function friendlyName(raw: string, receiver?: string | null, payer?: string | null): string {
  const up = plain(raw).trim();
  const pix = PIX.exec(up);
  if (pix) {
    const received = pix[1] === 'RECEBIDO';
    const who = (received ? payer : receiver)?.trim();
    if (who) return `Pix ${received ? 'de' : 'para'} ${who}`.slice(0, 200);
  }
  const key = merchantKey(raw).replace(/\*/g, ' ').replace(/\s+/g, ' ').trim();
  return title(key).slice(0, 200).trim();
}
