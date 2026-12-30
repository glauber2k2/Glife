// Gesto do botão da Glife IA (no estilo da gravação de áudio do WhatsApp), como máquina de estados pura:
// toque curto abre a conversa; segurar ≥ HOLD_MS (ou subir START_DY antes disso) começa a ouvir e soltar envia;
// arrastar LOCK_DY para cima trava (o dedo pode sair) e só "Enviar" envia. A tela traduz os toques em eventos e
// executa os efeitos. `dy` negativo = para cima (no topo do web largo, a tela inverte o sinal).

export const HOLD_MS = 250;
export const START_DY = 14;
export const LOCK_DY = 52;

export type HoldState =
  | { phase: 'idle' }
  | { phase: 'pressing'; since: number }
  | { phase: 'recording'; lockProgress: number }
  | { phase: 'locked' };

export type HoldEvent =
  /** já ouvindo, sem o dedo (widget "Falar") */
  | { type: 'listen' }
  | { type: 'down'; at: number }
  | { type: 'tick'; at: number }
  | { type: 'move'; dy: number }
  | { type: 'up'; at: number }
  | { type: 'send' }
  | { type: 'cancel' };

export type HoldEffect = 'openChat' | 'startVoice' | 'lock' | 'sendVoice' | 'cancelVoice';

const IDLE: HoldState = { phase: 'idle' };
const RECORDING: HoldState = { phase: 'recording', lockProgress: 0 };

export function holdStep(state: HoldState, event: HoldEvent): { state: HoldState; effect?: HoldEffect } {
  switch (state.phase) {
    case 'idle':
      if (event.type === 'listen') return { state: { phase: 'locked' }, effect: 'startVoice' };
      return event.type === 'down' ? { state: { phase: 'pressing', since: event.at } } : { state };
    case 'pressing':
      if (event.type === 'tick' && event.at - state.since >= HOLD_MS) return { state: RECORDING, effect: 'startVoice' };
      if (event.type === 'move' && -event.dy >= START_DY) return { state: RECORDING, effect: 'startVoice' };
      if (event.type === 'up') return { state: IDLE, effect: 'openChat' };
      if (event.type === 'cancel') return { state: IDLE };
      return { state };
    case 'recording':
      if (event.type === 'move') {
        const progress = Math.min(1, Math.max(0, -event.dy / LOCK_DY));
        return progress >= 1 ? { state: { phase: 'locked' }, effect: 'lock' } : { state: { phase: 'recording', lockProgress: progress } };
      }
      if (event.type === 'up' || event.type === 'send') return { state: IDLE, effect: 'sendVoice' };
      if (event.type === 'cancel') return { state: IDLE, effect: 'cancelVoice' };
      return { state };
    case 'locked':
      if (event.type === 'send') return { state: IDLE, effect: 'sendVoice' };
      if (event.type === 'cancel') return { state: IDLE, effect: 'cancelVoice' };
      return { state };
  }
}
