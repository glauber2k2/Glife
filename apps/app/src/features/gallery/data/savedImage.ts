// Resultado da redução no navegador: um endereço `blob:` que vira o arquivo a guardar.
export async function readSaved(uri: string): Promise<{ body: Blob | string; bytes: number; type: string }> {
  try {
    const blob = await (await fetch(uri)).blob();
    return { body: blob, bytes: blob.size, type: blob.type };
  } finally {
    URL.revokeObjectURL(uri);
  }
}
/** No navegador não sobra arquivo. */
export async function discardSaved(_uri: string): Promise<void> {}
