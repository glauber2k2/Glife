// A sobra de altura de uma coluna é dividida entre as linhas das listas dela: a lista conta as linhas, o bloco
// (e o que estiver em volta dele, como a cascata de entrada) cresce na proporção.
import { useCallback, useContext, useEffect, useId, useMemo, useState } from 'react';

import { BlockContext, FILL, useGrow } from './pane';
import { useTheme } from './theme';

export { BlockContext, FILL };

export function useGrowBlock(fill = false) {
  const t = useTheme();
  const grow = useGrow();
  const parent = useContext(BlockContext);
  const id = useId();
  const [counts, setCounts] = useState<Record<string, number>>({});
  const report = useCallback((child: string, rows: number) => setCounts((c) => ((c[child] ?? 0) === rows ? c : { ...c, [child]: rows })), []);
  const port = useMemo(() => ({ report }), [report]);
  const rows = fill ? FILL : Math.min(FILL, Object.values(counts).reduce((a, b) => a + b, 0));
  useEffect(() => {
    if ((!grow && rows < FILL) || !parent) return;
    parent.report(id, rows);
    return () => parent.report(id, 0);
  }, [grow, parent, id, rows]);
  const style = (grow || rows >= FILL) && rows > 0 ? (rows >= FILL ? { flexGrow: FILL } : { flexGrow: rows, maxHeight: rows * t.pane.rowMax + t.pane.columnPad }) : undefined;
  return { port, style };
}
