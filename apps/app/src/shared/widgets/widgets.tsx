// Na web não há widgets: a mesma porta, sem fazer nada.
import type { WidgetStore } from './store';

export const widgetsSupported = false;

const nothing: WidgetStore = {
  read: async () => ({ snapshot: null, money: false, voiceKey: '', opacity: {} }),
  epoch: () => 0,
  publish: async () => false,
  act: async () => false,
  drain: async () => undefined,
  choice: async () => ({ note: null, album: null }),
  choose: async () => undefined,
  toggleMoney: async () => undefined,
  setOpacity: async () => undefined,
  isVoiceKey: async () => false,
  clear: async () => undefined,
  subscribe: () => () => undefined,
};
export const widgetStore = nothing;
export async function redrawWidgets(): Promise<void> {}
export function registerWidgets(): void {}
