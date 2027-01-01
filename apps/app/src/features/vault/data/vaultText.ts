// Textos do cofre (funções puras, testadas). Nenhum deles carrega nome de item, usuário ou senha.
import { MASTER_MIN, checkMaster, sameMaster, strength, type CreateResult, type OpenResult, type RewrapResult, type SealedItem } from '@glife/domain/vault';

import type { BackupOutcome, BackupPlace, BackupState } from './backup';

const pad = (n: number) => String(n).padStart(2, '0');
const parse = (iso: string) => new Date(iso.replace(' ', 'T').replace(/([+-]\d\d)$/, '$1:00'));

/** "hoje às 22:10", "ontem às 08:00", "12/11/2026" */
export function whenText(iso: string, now = new Date()): string {
  const d = parse(iso);
  const days = Math.round((new Date(now).setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 86_400_000);
  const hour = `às ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  if (days === 0) return `hoje ${hour}`;
  if (days === 1) return `ontem ${hour}`;
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}
export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Dias que ainda faltam para sair da lixeira. */
export function trashText(deletedAt: string, now = new Date()): string {
  const left = 30 - Math.floor((now.getTime() - parse(deletedAt).getTime()) / 86_400_000);
  return left > 1 ? `Some em ${left} dias` : left === 1 ? 'Some amanhã' : 'Some depois do próximo backup';
}

/** O envio normal leva segundos: só avisa quando passa de um minuto. */
export const isOnlyHere = (item: SealedItem, now: number): boolean => item.unsent && now - parse(item.versions[0]!.createdAt).getTime() > 60_000;

export type OpenProblem = Extract<OpenResult, { ok: false }>;
export function openProblemText(p: OpenProblem, by: 'master' | 'kit' | 'biometrics'): string | null {
  switch (p.reason) {
    case 'cancel':
      return null;
    case 'wrong':
      return by === 'kit' ? 'Este kit não abre o cofre. Se você fez outro depois, use o mais novo.' : 'Senha-mestra incorreta.';
    case 'wait': {
      const s = Math.ceil(p.ms / 1000);
      return `Muitas tentativas. Espere ${s >= 60 ? `${Math.ceil(s / 60)} min` : `${s} s`} ou use a digital ou o kit.`;
    }
    case 'length':
      return 'Faltam ou sobram letras no código. São 9 grupos de 4.';
    case 'char':
      return 'Há uma letra que o kit não usa. Confira no papel.';
    case 'check':
      return 'Alguma letra está trocada. Confira no papel.';
    case 'changed':
      return 'A digital não abre mais o cofre aqui. Use a senha-mestra ou o kit e ligue a digital de novo.';
    case 'unavailable':
      return 'A digital não está disponível neste aparelho agora.';
    case 'locked':
      return 'O cofre trancou no meio. Tente de novo.';
    case 'error':
      return 'Não deu para usar a digital agora. Use a senha-mestra.';
  }
}

export const MASTER_HINT = `Pelo menos ${MASTER_MIN} caracteres. Pode ser uma frase.`;
/** O que dizer sobre a senha-mestra digitada; null: nada ainda. */
export function masterFeedback(master: string): { ok: boolean; text: string } | null {
  if (!master) return null;
  const check = checkMaster(master);
  if (check === 'short') return { ok: false, text: MASTER_HINT };
  if (check === 'obvious') return { ok: false, text: 'Fácil de adivinhar. Use palavras que não tenham a ver entre si.' };
  return strength(master) === 'strong' ? { ok: true, text: 'Muito forte' } : { ok: true, text: 'Serve. Com mais uma palavra fica melhor.' };
}
export const masterReady = (master: string, repeat: string) => checkMaster(master) === 'ok' && sameMaster(master, repeat);

export const createProblemText: Record<Exclude<CreateResult, 'ok'>, string> = {
  offline: 'Não deu para falar com o servidor, e o cofre só nasce com ele. Nada foi criado. Tente de novo com internet.',
  refused: 'O servidor recusou o cofre. É um erro do Glife, não da sua internet. Nada foi criado.',
  exists: 'Já existe um cofre nesta conta. Abra com a senha-mestra dele.',
};
export const rewrapProblemText: Record<Exclude<RewrapResult, 'ok'>, string> = {
  offline: 'Precisa de internet. Nada mudou, tente de novo.',
  refused: 'O servidor recusou a troca. É um erro do Glife, não da sua internet. Nada mudou.',
  unsure: 'A internet caiu no meio e não dá para saber se a troca valeu. Guarde o antigo e o novo, e tente de novo com internet.',
  changed_elsewhere: 'O cofre mudou em outro aparelho agora há pouco. Nada mudou aqui. Tente de novo.',
  read_only: 'Este cofre é de uma versão mais nova do Glife. Atualize o app para mudar.',
};

export const PLACE: Record<BackupPlace, string> = { drive: 'Google Drive', phone: 'Neste celular', other: 'Lugar escolhido por você' };
export const PHONE_WARNING = 'Este lugar é o próprio celular. Se ele quebrar, o backup vai junto.';
export const backupOutcomeText: Record<BackupOutcome, string> = {
  ok: 'Backup salvo e conferido',
  lost: 'O lugar do backup não deixa mais gravar. Escolha de novo.',
  failed: 'O backup não foi salvo. O anterior continua bom. Tente de novo.',
};
export function backupText(state: BackupState | null, place: BackupPlace, now = new Date()): string {
  if (!state) return ' ';
  if (!state.files.length) return 'Ainda não escolhido';
  if (state.problem === 'lost') return 'O lugar não deixa mais gravar. Escolha de novo';
  if (!state.lastAt) return `${PLACE[place]}, ainda sem cópia`;
  return `${PLACE[place]}, ${whenText(state.lastAt, now)}${state.problem ? '. A última tentativa falhou' : ', conferido'}`;
}
