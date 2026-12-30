import type { QueueOutcome } from '@glife/domain/gallery';

/** Código HTTP do armazenamento → resultado para a fila (0 = sem rede ou interrompido). */
export function putOutcome(status: number): QueueOutcome {
  if (status >= 200 && status < 300) return 'uploaded';
  if (status === 413 || status === 415) return 'rejected';
  if (status === 0 || status === 408 || status === 429 || status >= 500) return 'retry';
  return 'expired';
}
