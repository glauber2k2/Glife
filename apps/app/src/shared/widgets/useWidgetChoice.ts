import { useEffect, useState } from 'react';

import type { WidgetChoice } from './store';
import { widgetStore } from './widgets';

/** Nota e álbum escolhidos para os widgets, ao vivo; null enquanto lê. */
export function useWidgetChoice(): WidgetChoice | null {
  const [choice, setChoice] = useState<WidgetChoice | null>(null);
  useEffect(() => {
    let active = true;
    const read = () => void widgetStore.choice().then((c) => active && setChoice((prev) => (prev && prev.note === c.note && prev.album === c.album ? prev : c)));
    read();
    const stop = widgetStore.subscribe(read);
    return () => {
      active = false;
      stop();
    };
  }, []);
  return choice;
}
