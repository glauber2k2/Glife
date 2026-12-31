// Mantém os widgets da tela inicial em dia: junta a fatia de cada feature, grava o retrato no aparelho e pede o
// redesenho; e leva ao banco o que foi tocado neles. Sem sessão, nada do usuário fica no aparelho nem na tela inicial.
import { useAgendaWidgets, useCompleteReminder } from '@/features/agenda';
import { useBibleWidgets, useMarkPlanRead } from '@/features/bible';
import { useDietWidgets, useEatMeal } from '@/features/diet';
import { useInvestmentsWidgets, useShoppingWidgetActions, useShoppingWidgets } from '@/features/finance';
import { useAlbumWidgets } from '@/features/gallery';
import { useCaptureFromWidget, useInboxWidgets } from '@/features/inbox';
import { useNotesWidgets } from '@/features/notes';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { errorText } from '@/shared/lib/errorText';
import { useToast } from '@/shared/ui';
import { redrawWidgets, widgetStore, widgetsSupported, type WidgetSlices } from '@/shared/widgets';

import { deliver, type WidgetActions } from './widgetQueue';

const DEBOUNCE_MS = 800;

/** Apaga retrato, fila e escolhas e redesenha os widgets sem dados. */
export async function clearWidgets(): Promise<void> {
  await widgetStore.clear();
  await redrawWidgets();
}

export function WidgetsSync({ userId, signedOut }: { userId: string | null; signedOut: boolean }) {
  useEffect(() => {
    if (widgetsSupported && signedOut) void clearWidgets().catch((e) => console.warn('Widgets não limpos', e));
  }, [signedOut]);
  return widgetsSupported && userId ? <Live key={userId} owner={userId} /> : null;
}

function Live({ owner }: { owner: string }) {
  const toast = useToast();
  const [epoch] = useState(() => widgetStore.epoch());
  const [, setTick] = useState(0);

  const agenda = useAgendaWidgets();
  const diet = useDietWidgets();
  const bible = useBibleWidgets();
  const shopping = useShoppingWidgets();
  const investments = useInvestmentsWidgets();
  const inbox = useInboxWidgets();
  const notes = useNotesWidgets();
  const album = useAlbumWidgets();
  const slices = useMemo<Partial<WidgetSlices>>(
    () => Object.fromEntries(Object.entries({ agenda, diet, bible, shopping, investments, inbox, notes, album }).filter(([, v]) => v !== null)),
    [agenda, diet, bible, shopping, investments, inbox, notes, album],
  );

  // Grava só o que mudou. Ao sair para a tela inicial, o que estava esperando vai na hora.
  const sent = useRef('');
  const waiting = useRef<Partial<WidgetSlices> | null>(null);
  const publish = useCallback(async () => {
    const next = waiting.current;
    waiting.current = null;
    if (!next || !Object.keys(next).length) return;
    const text = JSON.stringify(next);
    if (text === sent.current) return;
    if (await widgetStore.publish(epoch, owner, next)) {
      sent.current = text;
      await redrawWidgets();
    }
  }, [epoch, owner]);
  const publishSafely = useCallback(() => void publish().catch((e) => console.warn('Widgets não atualizados', e)), [publish]);
  useEffect(() => {
    waiting.current = slices;
    const id = setTimeout(publishSafely, DEBOUNCE_MS);
    return () => clearTimeout(id);
  }, [slices, publishSafely]);

  const completeReminder = useCompleteReminder();
  const eatMeal = useEatMeal();
  const markRead = useMarkPlanRead();
  const capture = useCaptureFromWidget();
  const { addItem, setInCart, uncheckAll } = useShoppingWidgetActions();
  const actions = useMemo<WidgetActions | null>(
    () => (completeReminder && eatMeal && markRead && capture ? { completeReminder, eatMeal, markRead, addItem, capture, setInCart, uncheckAll } : null),
    [completeReminder, eatMeal, markRead, addItem, capture, setInCart, uncheckAll],
  );
  const drain = useCallback(() => {
    if (!actions) return;
    void widgetStore
      .drain(owner, (q) => deliver(q, actions, (e) => toast({ message: `O toque no widget não valeu. ${errorText(e)}` })))
      .catch((e) => console.warn('Ações dos widgets não gravadas', e));
  }, [actions, owner, toast]);
  useEffect(() => {
    drain();
    return widgetStore.subscribe(drain);
  }, [drain]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') {
        setTick((n) => n + 1); // o dia pode ter virado
        drain();
      } else publishSafely();
    });
    return () => sub.remove();
  }, [drain, publishSafely]);
  return null;
}
