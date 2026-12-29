// Lista curta de linhas em duas colunas quando a folha comporta; no celular, uma lista só.
import { Children, type ReactNode } from 'react';

import { ListGroup } from './Card';
import { Pair, usePane } from './pane';
import { frame as limits } from './theme/tokens';

export function ListColumns({ children }: { children: ReactNode }) {
  const { flat, width } = usePane();
  const rows = Children.toArray(children).filter(Boolean);
  if (!flat || width < limits.twoLists || rows.length < 4) return <ListGroup>{rows}</ListGroup>;
  const half = Math.ceil(rows.length / 2);
  return (
    <Pair>
      <ListGroup>{rows.slice(0, half)}</ListGroup>
      <ListGroup>{rows.slice(half)}</ListGroup>
    </Pair>
  );
}
