// Esqueleto das telas da Bíblia: a mesma tela padrão do app (cabeçalho, ferramentas, colunas, CTA) com a cascata de
// entrada e o voltar para o início do módulo.
import type { Href } from 'expo-router';
import type { ReactNode } from 'react';

import { BackHeader, Reveal, Screen } from '@/shared/ui';

export interface BibleScaffoldProps {
  title: string;
  /** de onde veio (linha pequena junto do título) */
  origin?: string;
  fallback?: Href;
  /** até 2 ações à direita; o "…" é sempre a última */
  actions?: ReactNode;
  /** faixa de ferramentas (segmentos ou busca) */
  strip?: ReactNode;
  /** ação principal */
  footer?: ReactNode;
  /** sem a cascata de entrada (listas que mudam muito, como a busca) */
  still?: boolean;
  /** folhas e diálogos por cima da tela */
  overlay?: ReactNode;
  children: ReactNode;
}

export function BibleScaffold({ title, origin, fallback = '/biblia', actions, strip, footer, still, overlay, children }: BibleScaffoldProps) {
  return (
    <Screen header={<BackHeader title={title} subtitle={origin} backLabel={origin} fallback={fallback} right={actions} />} toolbar={strip} footer={footer}>
      {still ? children : <Reveal>{children}</Reveal>}
      {overlay}
    </Screen>
  );
}
