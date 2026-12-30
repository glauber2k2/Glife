import type { Box } from './photoText';

// De qual miniatura a foto aberta cresce. Vale para a próxima abertura dessa mesma foto e só uma vez.
let next: { id: string; from: Box } | null = null;

export const setFlight = (id: string, from: Box): void => void (next = { id, from });
export function takeFlight(id: string): Box | null {
  const from = next?.id === id ? next.from : null;
  next = null;
  return from;
}
