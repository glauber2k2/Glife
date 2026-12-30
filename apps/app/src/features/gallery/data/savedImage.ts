// Resultado da redução no navegador: um endereço `blob:` que vira o arquivo a guardar.
export interface SavedImage {
  body: Blob | string;
  bytes: number;
  type: string;
  /** false = o arquivo saiu cortado */
  whole: boolean;
}

export async function readSaved(uri: string): Promise<SavedImage> {
  try {
    const blob = await (await fetch(uri)).blob();
    return { body: blob, bytes: blob.size, type: blob.type, whole: true };
  } finally {
    URL.revokeObjectURL(uri);
  }
}
/** O navegador só diz que está cheio na hora de guardar. */
export const hasRoom = (): boolean => true;
/** No navegador não sobra arquivo. */
export async function discardSaved(_uri: string): Promise<void> {}
