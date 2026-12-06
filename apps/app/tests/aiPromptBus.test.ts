import { describe, expect, it, vi } from 'vitest';

import { createContextStore, createPromptBus } from '../src/shared/lib/aiPrompt';

describe('pedido para a Glife IA', () => {
  it('guarda o pedido até alguém pegar, e só entrega uma vez', () => {
    const bus = createPromptBus();
    bus.ask({ text: 'oi' });
    expect(bus.take()).toEqual({ text: 'oi' });
    expect(bus.take()).toBeNull();
  });

  it('avisa quem escuta e para de avisar ao sair', () => {
    const bus = createPromptBus();
    const fn = vi.fn();
    const off = bus.subscribe(fn);
    bus.ask({ text: 'a' });
    expect(fn).toHaveBeenCalledTimes(1);
    off();
    bus.ask({ text: 'b' });
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('pedido novo substitui o que ainda não foi pego; texto vazio é ignorado', () => {
    const bus = createPromptBus();
    bus.ask({ text: 'primeiro' });
    bus.ask({ text: 'segundo' });
    bus.ask({ text: '   ' });
    expect(bus.take()).toEqual({ text: 'segundo' });
  });
});

describe('contexto da conversa', () => {
  it('guarda o contexto, avisa quem escuta e some ao limpar', () => {
    const store = createContextStore();
    const fn = vi.fn();
    const off = store.subscribe(fn);
    expect(store.get()).toBeNull();
    store.set({ label: 'Romanos 8', topic: 'bible', attachments: [{ name: 'a.txt', text: 'x' }] });
    expect(store.get()?.label).toBe('Romanos 8');
    store.set(null);
    expect(store.get()).toBeNull();
    expect(fn).toHaveBeenCalledTimes(2);
    off();
  });
});
