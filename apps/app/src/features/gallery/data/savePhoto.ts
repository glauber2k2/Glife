// Enviar e baixar no navegador: compartilhar do sistema quando existe; senão, um download por foto.
import type { ExportFile } from './exportPhotos';

/** `needs_tap`: o navegador só abre o compartilhar logo depois de um toque, e juntar as fotos demorou. */
export type Shared = 'shared' | 'saved' | 'cancelled' | 'needs_tap';

/** Intervalo entre downloads: seguidos demais, o navegador perde alguns. */
const BETWEEN_MS = 200;
/** Tempo para o download começar antes de soltar o endereço. */
const REVOKE_MS = 10_000;

/** Fotos já lidas, para o segundo toque não ler tudo de novo. */
const read = new WeakMap<ExportFile, File>();
async function toFile(f: ExportFile): Promise<File> {
  const have = read.get(f);
  if (have) return have;
  const file = new File([await (await fetch(f.uri)).blob()], f.name, { type: f.mime });
  read.set(f, file);
  return file;
}

/** Baixar grava em arquivo próprio do aparelho? No navegador, vai para a pasta de downloads. */
export const savesToDevice = false;

export async function saveFiles(files: ExportFile[]): Promise<Shared> {
  for (const f of files) {
    const url = URL.createObjectURL(await toFile(f));
    const a = document.createElement('a');
    a.href = url;
    a.download = f.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), REVOKE_MS);
    if (files.length > 1) await new Promise((r) => setTimeout(r, BETWEEN_MS));
  }
  return 'saved';
}

/** `tapped`: chamado direto de um toque, com as fotos prontas. */
export async function shareFiles(files: ExportFile[], tapped = false): Promise<Shared> {
  const data = { files: await Promise.all(files.map(toFile)) };
  if (!navigator.canShare?.(data)) return saveFiles(files);
  try {
    await navigator.share(data);
    return 'shared';
  } catch (e) {
    const name = (e as { name?: unknown }).name;
    if (name === 'AbortError') return 'cancelled';
    // Recusou mesmo com o toque: passou do limite do navegador (o Chrome aceita poucas fotos por vez).
    if (name === 'NotAllowedError' && !tapped) return 'needs_tap';
    return saveFiles(files);
  }
}
