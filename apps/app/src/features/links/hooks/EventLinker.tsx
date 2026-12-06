// Porta de busca de eventos para vincular a outros itens (ex.: "Ligar a…" no leitor da Bíblia), entregue pela
// feature de agenda na raiz sem criar acoplamento entre features.
import { createContext, useContext, type ReactNode } from 'react';

export interface EventChoice {
  id: string;
  title: string;
  meta?: string;
}

export interface EventLinkerPort {
  search(query: string): Promise<EventChoice[]>;
}

const EventLinkerContext = createContext<EventLinkerPort | null>(null);

export function EventLinkerProvider({ port, children }: { port: EventLinkerPort | null; children: ReactNode }) {
  return <EventLinkerContext.Provider value={port}>{children}</EventLinkerContext.Provider>;
}

export function useEventLinker(): EventLinkerPort | null {
  return useContext(EventLinkerContext);
}
