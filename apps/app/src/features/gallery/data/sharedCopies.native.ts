// Cópias entregues ao compartilhar do Android, com a legenda no nome do arquivo.
import { Directory, Paths } from 'expo-file-system';

const folder = () => new Directory(Paths.cache, 'enviar');
export const sharedCopies = {
  folder,
  clear() {
    const dir = folder();
    if (dir.exists) dir.delete();
  },
};
