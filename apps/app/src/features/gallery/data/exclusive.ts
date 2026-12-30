interface Locks {
  request<T>(name: string, run: () => Promise<T>): Promise<T>;
}

/** Só uma aba do navegador envia por vez; no Android (e em navegador sem essa função) há um enviador só. */
export function exclusive<T>(run: () => Promise<T>): Promise<T> {
  const locks = (globalThis.navigator as { locks?: Locks } | undefined)?.locks;
  return locks ? locks.request('glife-galeria-envio', run) : run();
}
