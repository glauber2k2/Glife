// Câmera e seletor de fotos do sistema. No Android o seletor não pede acesso à galeria inteira; a câmera pede no primeiro uso.
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

import { exifDateOf } from './exifDate';
import { UserFacingError } from '@/shared/lib/errorText';

import { isDiskFull } from './imageFile';
import type { PhotoSource } from './prepareImage';

/** O EXIF fica no começo do JPEG. */
const EXIF_BYTES = 256 * 1024;
const OPTIONS: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], exif: true, quality: 1 };

/** Arquivo do navegador (seletor, arrastar ou colar) → foto a preparar. */
export async function fromFile(file: File): Promise<PhotoSource> {
  const head = await file.slice(0, EXIF_BYTES).arrayBuffer().catch(() => new ArrayBuffer(0));
  return { uri: URL.createObjectURL(file), file, width: 0, height: 0, exifDate: exifDateOf(new Uint8Array(head)), modified: file.lastModified };
}

function fromAsset(a: ImagePicker.ImagePickerAsset): Promise<PhotoSource> | PhotoSource {
  if (a.file) {
    URL.revokeObjectURL(a.uri);
    return fromFile(a.file);
  }
  const exif = a.exif as { DateTimeOriginal?: unknown; DateTime?: unknown } | null | undefined;
  const date = exif?.DateTimeOriginal ?? exif?.DateTime;
  return { uri: a.uri, width: a.width, height: a.height, exifDate: typeof date === 'string' ? date : null };
}
const sourcesOf = (result: ImagePicker.ImagePickerResult | ImagePicker.ImagePickerErrorResult | null) =>
  result && 'assets' in result && result.assets ? Promise.all(result.assets.map(fromAsset)) : Promise.resolve([]);

/** No Android uma foto que não pode ser copiada derruba a escolha inteira, sem dizer qual. */
const explain = (e: unknown): never => {
  throw new UserFacingError(isDiskFull(e) ? 'Seu aparelho está sem espaço para trazer as fotos.' : 'Uma das fotos escolhidas não pôde ser lida. Escolha de novo, sem ela.');
};

export const photoPicker = {
  async camera(): Promise<PhotoSource[] | 'denied'> {
    if (!(await ImagePicker.requestCameraPermissionsAsync()).granted) return 'denied';
    return sourcesOf(await ImagePicker.launchCameraAsync(OPTIONS));
  },
  async library(): Promise<PhotoSource[]> {
    return sourcesOf(await ImagePicker.launchImageLibraryAsync({ ...OPTIONS, allowsMultipleSelection: true, orderedSelection: true }).catch(explain));
  },
  /** Fotos de quando o Android fechou o app com a câmera ou o seletor abertos. */
  async lost(): Promise<PhotoSource[]> {
    return Platform.OS === 'android' ? sourcesOf(await ImagePicker.getPendingResultAsync()) : [];
  },
};
