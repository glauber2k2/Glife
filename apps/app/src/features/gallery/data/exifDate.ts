// Data em que a câmera tirou a foto, lida do JPEG (no navegador o seletor não informa). Qualquer coisa fora do esperado = null.

const EXIF_IFD = 0x8769;
const DATE_ORIGINAL = 0x9003;
const DATE_TEXT = 19;

/** "AAAA:MM:DD HH:MM:SS" do EXIF, ou null. Basta o começo do arquivo. */
export function exifDateOf(bytes: Uint8Array): string | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  try {
    if (view.getUint16(0) !== 0xffd8) return null;
    let at = 2;
    while (view.getUint8(at) === 0xff) {
      const marker = view.getUint8(at + 1);
      if (marker === 0xda) return null;
      const size = view.getUint16(at + 2);
      if (marker === 0xe1 && view.getUint32(at + 4) === 0x45786966) return dateIn(view, at + 10);
      at += 2 + size;
    }
    return null;
  } catch {
    return null; // leitura além do fim: arquivo cortado ou malformado
  }
}

function dateIn(view: DataView, tiff: number): string | null {
  const little = view.getUint16(tiff) === 0x4949;
  /** posição da entrada `tag` na tabela que começa em `ifd` */
  const entry = (ifd: number, tag: number): number | null => {
    const count = view.getUint16(ifd, little);
    for (let i = 0; i < count; i++) if (view.getUint16(ifd + 2 + i * 12, little) === tag) return ifd + 2 + i * 12;
    return null;
  };
  const pointer = entry(tiff + view.getUint32(tiff + 4, little), EXIF_IFD);
  if (pointer === null) return null;
  const date = entry(tiff + view.getUint32(pointer + 8, little), DATE_ORIGINAL);
  if (date === null) return null;
  const start = tiff + view.getUint32(date + 8, little);
  return Array.from({ length: DATE_TEXT }, (_, i) => String.fromCharCode(view.getUint8(start + i))).join('');
}
