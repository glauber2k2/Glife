// Taxa diária do CDI pela API pública do Banco Central (série 12 do SGS): grátis, sem chave e sem dados do usuário.
import type { CdiRate } from '@glife/domain/finance';
import { z } from 'zod';

export interface CdiClient {
  rates(from: string, to: string): Promise<CdiRate[]>;
}

type FetchFn = (url: string) => Promise<{ ok: boolean; json(): Promise<unknown> }>;

const URL = 'https://api.bcb.gov.br/dados/serie/bcdata.sgs.12/dados?formato=json';
const brDate = (iso: string) => iso.split('-').reverse().join('/');
const rowsSchema = z.array(
  z.object({
    data: z.string().regex(/^\d{2}\/\d{2}\/\d{4}$/),
    valor: z.string().regex(/^-?\d+(\.\d+)?$/),
  }),
);

export function createCdiClient(fetchFn: FetchFn = (url) => fetch(url)): CdiClient {
  return {
    async rates(from, to) {
      const res = await fetchFn(`${URL}&dataInicial=${brDate(from)}&dataFinal=${brDate(to)}`);
      if (!res.ok) throw new Error('CDI indisponível');
      return rowsSchema.parse(await res.json()).map((r) => ({ date: r.data.split('/').reverse().join('-'), pct: Number(r.valor) }));
    },
  };
}
