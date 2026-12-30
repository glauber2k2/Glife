// Módulo nativo do Glife (só Android): enviar várias imagens de uma vez e salvar em Imagens › Glife, sem pedir acesso à
// galeria do aparelho. O expo-sharing envia um arquivo por vez; o expo-media-library pede acesso a todas as fotos.
import { requireNativeModule } from 'expo';

interface PhotoExportModule {
  canSave: boolean;
  share(uris: string[], mime: string): Promise<void>;
  save(uri: string, name: string, mime: string): Promise<string>;
  discard(uris: string[]): Promise<void>;
}
const native = requireNativeModule<PhotoExportModule>('PhotoExport');

/** false antes do Android 10 */
export const canSaveToPictures: boolean = native.canSave;
/** Abre o compartilhar do sistema; `uris` são endereços `content://`. */
export const shareImages = (uris: string[], mime: string): Promise<void> => native.share(uris, mime);
/** Devolve o endereço da imagem criada, para `discardPictures`. */
export const saveToPictures = (uri: string, name: string, mime: string): Promise<string> => native.save(uri, name, mime);
/** Apaga de Imagens as que este envio acabou de criar. */
export const discardPictures = (saved: string[]): Promise<void> => native.discard(saved);
