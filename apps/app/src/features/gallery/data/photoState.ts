// Em que pé está cada foto e as frases da saída da conta. Regras puras, usadas pelos selos, detalhes e avisos.
import type { MediaItem, QueueEntry } from '@glife/domain/gallery';

/** `elsewhere`: foi adicionada em outro aparelho e ainda não subiu de lá. */
export type PhotoState = 'sent' | 'sending' | 'waiting' | 'space' | 'rejected' | 'auth' | 'elsewhere';

export function photoState(media: MediaItem, entry: QueueEntry | null | undefined, online: boolean): PhotoState {
  if (media.uploaded_at !== null) return 'sent';
  if (!entry) return 'elsewhere';
  if (entry.pause) return entry.pause;
  return online && entry.attempts === 0 ? 'sending' : 'waiting';
}

/** Selo sobre a miniatura; null = nada a dizer. */
export const PHOTO_BADGE: Record<PhotoState, string | null> = {
  sent: null,
  sending: null,
  waiting: 'Esperando a internet',
  space: 'Sem espaço',
  rejected: 'Não subiu',
  auth: null,
  elsewhere: null,
};

/** Linha "Envio" dos detalhes da foto. */
export const PHOTO_SITUATION: Record<PhotoState, string> = {
  sent: 'Guardada na nuvem',
  sending: 'Enviando',
  waiting: 'Esperando a internet',
  space: 'Sem espaço. Esperando no aparelho',
  rejected: 'Não subiu',
  auth: 'Esperando você entrar de novo',
  elsewhere: 'Ainda não subiu do outro aparelho',
};

/** O que segura a fila, para a saída da conta. */
export type ExitStatus = 'ok' | 'offline' | 'space' | 'rejected';

export function exitStatus(queue: QueueEntry[], online: boolean): ExitStatus {
  if (!online) return 'offline';
  if (queue.some((q) => q.pause === 'space')) return 'space';
  return queue.some((q) => q.pause === 'rejected') ? 'rejected' : 'ok';
}

export function exitQuestion(count: number, status: ExitStatus): { title: string; canSend: boolean; reason: string } {
  const one = count === 1;
  const lose = one ? 'ela se perde' : 'elas se perdem';
  return {
    title: one ? '1 foto ainda não subiu' : `${count} fotos ainda não subiram`,
    canSend: status === 'ok' || status === 'rejected',
    reason:
      status === 'offline'
        ? `Sem internet para enviar agora. Se você sair, ${lose}.`
        : status === 'space'
          ? `Sem espaço na nuvem para enviar. Se você sair, ${lose}.`
          : `Se você sair agora, ${lose}.`,
  };
}
