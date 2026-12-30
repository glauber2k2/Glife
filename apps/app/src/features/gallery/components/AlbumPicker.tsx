import type { AlbumView } from '@glife/domain/gallery';
import { FolderPlus } from 'lucide-react-native';
import { ScrollView } from 'react-native';

import { ListGroup, ListItem, NavRow, Sheet, makeStyles } from '@/shared/ui';

import { countText } from '../data/photoText';
import { AlbumThumb } from './AlbumCover';

export function AlbumPicker({ visible, albums, count, onClose, onPick, onCreate }: { visible: boolean; albums: AlbumView[]; /** quantas fotos vão entrar */ count: number; onClose: () => void; onPick: (album: AlbumView) => void; onCreate: () => void }) {
  const s = useStyles();
  return (
    <Sheet visible={visible} onClose={onClose} title="Pôr em qual álbum?" subtitle={countText(count)}>
      <ScrollView style={s.scroll}>
        <ListGroup>
          {albums.map((a) => (
            <ListItem key={a.id} leading={<AlbumThumb photos={a.photos} />} title={a.name} subtitle={countText(a.photos.length)} onPress={() => onPick(a)} />
          ))}
          <NavRow icon={FolderPlus} module="gallery" label="Novo álbum" onPress={onCreate} />
        </ListGroup>
      </ScrollView>
    </Sheet>
  );
}

const useStyles = makeStyles((t) => ({ scroll: { flexGrow: 0, flexShrink: 1, minHeight: t.space[0], maxHeight: t.layout.pickerListMaxHeight } }));
