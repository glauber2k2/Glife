// Escolher um arquivo para ler. No Android o sistema entrega uma cópia ao app; `forget` a apaga (pode ter senha aberta).
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { Platform } from 'react-native';

export interface PickedFile {
  name: string;
  size: number;
  read(): Promise<string>;
  forget(): void;
}

/** null: cancelou. */
export async function pickFile(): Promise<PickedFile | null> {
  const res = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true, type: '*/*' });
  const asset = res.canceled ? undefined : res.assets[0];
  if (!asset) return null;
  const web = asset.file;
  if (Platform.OS === 'web' && web) return { name: asset.name, size: web.size, read: () => web.text(), forget: () => undefined };
  const copy = new File(asset.uri);
  return {
    name: asset.name,
    size: asset.size ?? copy.size ?? 0,
    read: () => copy.text(),
    forget() {
      try {
        if (copy.exists) copy.delete();
      } catch {
        // O Android limpa a pasta de cópias sozinho.
      }
    },
  };
}
