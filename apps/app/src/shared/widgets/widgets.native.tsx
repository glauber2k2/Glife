'use no memo';
// Liga os widgets ao Android: responde ao sistema (com o app fechado, inclusive) e redesenha quando os dados mudam.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { localNow } from '@glife/domain/time';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { registerWidgetTaskHandler, requestWidgetUpdate, type WidgetInfo, type WidgetTaskHandlerProps } from 'react-native-android-widget';

import { newWidgetUid } from './uid';
import { parseAction } from './actions';
import { ACT, TOGGLE_MONEY } from './clicks';
import { drawWidget } from './draw/widgets';
import { WIDGET_NAMES, isWidgetName, type WidgetName } from './names';
import { createWidgetStore, type WidgetState } from './store';

export const widgetsSupported = Platform.OS === 'android';
export const widgetStore = createWidgetStore(AsyncStorage, newWidgetUid);

function represent(name: WidgetName, info: Pick<WidgetInfo, 'width' | 'height'>, state: WidgetState) {
  const frame = { ...state, now: localNow(), w: info.width, h: info.height };
  return { light: drawWidget(name, { ...frame, scheme: 'light' }), dark: drawWidget(name, { ...frame, scheme: 'dark' }) };
}

/** Redesenha os widgets que estão na tela inicial. Um que falhe não impede os outros. */
export async function redrawWidgets(): Promise<void> {
  if (!widgetsSupported) return;
  const state = await widgetStore.read();
  await Promise.all(
    WIDGET_NAMES.map((name) =>
      requestWidgetUpdate({ widgetName: name, renderWidget: (info) => represent(name, info, state) }).catch((e) => console.warn('Widget não redesenhado', name, e)),
    ),
  );
}

/** Lembrete ou refeição já resolvidos não tocam mais; o app refaz os avisos ao abrir. */
async function silence(raw: ReturnType<typeof parseAction>) {
  if (raw?.type !== 'reminder' && raw?.type !== 'meal') return;
  const { snapshot } = await widgetStore.read();
  const key =
    raw.type === 'meal'
      ? `meal:${raw.id}:${raw.date}`
      : snapshot?.agenda?.items.find((i) => i.kind === 'reminder' && i.id === raw.id && i.date === raw.date && i.time === raw.time)?.notice;
  if (!key) return;
  for (const id of [key, `${key}:adiado`]) {
    await Notifications.cancelScheduledNotificationAsync(id).catch(() => undefined);
    await Notifications.dismissNotificationAsync(id).catch(() => undefined);
  }
}

async function onWidget({ widgetInfo, widgetAction, clickAction, clickActionData, renderWidget }: WidgetTaskHandlerProps) {
  const { widgetName: name } = widgetInfo;
  if (!isWidgetName(name) || widgetAction === 'WIDGET_DELETED') return;
  if (widgetAction === 'WIDGET_CLICK') {
    if (clickAction === TOGGLE_MONEY) await widgetStore.toggleMoney();
    if (clickAction === ACT) {
      const action = parseAction(clickActionData?.action);
      if (action && (await widgetStore.act(action))) await silence(action);
    }
    // O mesmo dado pode estar em mais de um widget.
    await redrawWidgets();
    return;
  }
  renderWidget(represent(name, widgetInfo, await widgetStore.read()));
}

export function registerWidgets(): void {
  if (widgetsSupported) registerWidgetTaskHandler(onWidget);
}
