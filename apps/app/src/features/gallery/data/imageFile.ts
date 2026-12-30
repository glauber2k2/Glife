import { UserFacingError } from '@/shared/lib/errorText';

/**
 * O arquivo chegou ao fim? O Android não avisa quando o disco enche no meio da gravação: sobra uma imagem cortada.
 * JPEG termina em FF D9; WebP declara o próprio tamanho no começo.
 */
export function isWhole(bytes: Uint8Array, mime: string): boolean {
  if (mime === 'image/jpeg') return bytes.length > 4 && bytes.at(-2) === 0xff && bytes.at(-1) === 0xd9;
  if (bytes.length < 12) return false;
  return new DataView(bytes.buffer, bytes.byteOffset).getUint32(4, true) + 8 <= bytes.length;
}

export const isDiskFull = (error: unknown): boolean => /ENOSPC|no space left/i.test(error instanceof Error ? error.message : String(error));

export const noSpace = () => new UserFacingError('Seu aparelho está sem espaço para guardar esta foto.');
