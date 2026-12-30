// Onde os arquivos moram. Trocar de provedor (Cloudflare R2) é escrever outra `MediaStore`: nenhuma tela muda.
import type { SupabaseClient } from '@supabase/supabase-js';

export interface MediaStore {
  createUploadUrl(key: string): Promise<string>;
  /** null = o arquivo não existe */
  stat(key: string): Promise<{ bytes: number } | null>;
  /** chave → endereço; chave sem arquivo fica de fora */
  createViewUrls(keys: string[], seconds: number): Promise<Record<string, string>>;
  /** apagar o que já não existe não é erro */
  remove(keys: string[]): Promise<void>;
}

const BUCKET = 'media';

/** O erro do provedor pode citar a chave do arquivo: nunca segue adiante. */
const failed = (what: string) => new Error(`storage: ${what}`);

function isMissing(error: unknown): boolean {
  const e = error as { status?: unknown; statusCode?: unknown };
  return String(e.status) === '404' || String(e.statusCode) === '404';
}

export function createSupabaseStore(storage: SupabaseClient['storage']): MediaStore {
  const bucket = () => storage.from(BUCKET);
  return {
    async createUploadUrl(key) {
      const { data, error } = await bucket().createSignedUploadUrl(key, { upsert: true });
      if (error || !data) throw failed('upload');
      return data.signedUrl;
    },
    async stat(key) {
      const { data, error } = await bucket().info(key);
      if (error && isMissing(error)) return null;
      if (error || typeof data?.size !== 'number') throw failed('info');
      return { bytes: data.size };
    },
    async createViewUrls(keys, seconds) {
      const { data, error } = await bucket().createSignedUrls(keys, seconds);
      if (error || !data) throw failed('view');
      return Object.fromEntries(data.flatMap((d) => (d.path && d.signedUrl && !d.error ? [[d.path, d.signedUrl]] : [])));
    },
    async remove(keys) {
      const { error } = await bucket().remove(keys);
      if (error) throw failed('remove');
    },
  };
}
