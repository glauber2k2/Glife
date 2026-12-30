// Fotos que saem do Glife (enviar e baixar): junta os arquivos inteiros, com nome legível. Sem tela e sem aparelho.
import { clipText, type MediaItem, type MediaMime } from '@glife/domain/gallery';
import { localNow } from '@glife/domain/time';

import type { PhotoLoader } from './photoLoader';

export const EXPORT_MAX = 100;
const NAME_MAX = 80;

export interface ExportFile {
  uri: string;
  name: string;
  mime: MediaMime;
}

/** O que Windows, Android e os navegadores recusam num nome de arquivo. */
const FORBIDDEN = /[\u0000-\u001f\u007f/\\:*?"<>|]+/g;

/** `taken` em minúsculas. */
export function fileName(media: MediaItem, taken: ReadonlySet<string>): string {
  const { date, time } = localNow(new Date(media.taken_at));
  const clean = media.caption.replace(FORBIDDEN, ' ').replace(/\s+/g, ' ').replace(/^[ .]+|[ .]+$/g, '');
  const base = clipText(clean, NAME_MAX) || `Foto ${date} ${time.replace(':', 'h')}`;
  const ext = media.mime === 'image/jpeg' ? 'jpg' : 'webp';
  let name = `${base}.${ext}`;
  for (let n = 2; taken.has(name.toLowerCase()); n++) name = `${base} ${n}.${ext}`;
  return name;
}

/** Uma por vez. Cancelar devolve nada. */
export async function collectPhotos(media: MediaItem[], load: PhotoLoader['load'], onStep: (done: number) => void, signal: AbortSignal): Promise<{ files: ExportFile[]; missing: number }> {
  const files: ExportFile[] = [];
  const taken = new Set<string>();
  let missing = 0;
  for (const [i, m] of media.entries()) {
    const { uri } = await load(m.id, 'photo', m.uploaded_at !== null);
    if (signal.aborted) return { files: [], missing: 0 };
    if (uri) {
      const name = fileName(m, taken);
      taken.add(name.toLowerCase());
      files.push({ uri, name, mime: m.mime });
    } else missing++;
    onStep(i + 1);
  }
  return { files, missing };
}

/** null = nada a avisar */
export function exportProblem({ asked, missing }: { asked: number; missing: number }): string | null {
  if (asked > EXPORT_MAX) return `Escolha até ${EXPORT_MAX} fotos por vez.`;
  if (!missing) return null;
  return missing === 1 ? '1 foto não está neste aparelho e precisa de internet.' : `${missing} fotos não estão neste aparelho e precisam de internet.`;
}

export function savedText(count: number, device: boolean): string {
  const one = count === 1;
  if (device) return one ? 'Foto salva em Imagens, na pasta Glife' : `${count} fotos salvas em Imagens, na pasta Glife`;
  return one ? 'Foto baixada' : `${count} fotos baixadas`;
}
