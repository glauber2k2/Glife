import { Camera, ImagePlus, Images, type LucideIcon } from 'lucide-react-native';
import { Platform, Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { ModuleIcon, Sheet, SurfaceProvider, Text, makeStyles, useFrame, usePress } from '@/shared/ui';

export interface AddPhotosSheetProps {
  visible: boolean;
  onClose: () => void;
  onPick: (from: 'camera' | 'library') => void;
}

/** Câmera ou seletor; no computador, área que aceita arrastar ou abre o seletor. */
export function AddPhotosSheet({ visible, onClose, onPick }: AddPhotosSheetProps) {
  const s = useStyles();
  const desktop = useFrame().kind === 'sidebar' && Platform.OS === 'web';
  return (
    <Sheet visible={visible} onClose={onClose} title="Adicionar fotos">
      {desktop ? (
        <Option icon={ImagePlus} title="Arraste as fotos para cá" caption="ou clique para escolher no computador" drop onPress={() => onPick('library')} />
      ) : (
        <View style={s.row}>
          <Option icon={Camera} title="Tirar foto" caption="Abre a câmera" onPress={() => onPick('camera')} />
          <Option icon={Images} title="Escolher fotos" caption="Uma ou várias" onPress={() => onPick('library')} />
        </View>
      )}
      <Text variant="small" tone="tertiary">
        Sem internet, a foto já aparece aqui e sobe sozinha quando a conexão voltar.
      </Text>
    </Sheet>
  );
}

function Option({ icon, title, caption, drop, onPress }: { icon: LucideIcon; title: string; caption: string; drop?: boolean; onPress: () => void }) {
  const s = useStyles();
  const press = usePress();
  const align = drop ? 'center' : undefined;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${title}. ${caption}`} onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut} style={!drop && s.cell}>
      <Animated.View style={[s.option, drop && s.drop, press.style]}>
        <SurfaceProvider value="bg">
          <ModuleIcon icon={icon} module="gallery" />
        </SurfaceProvider>
        <View>
          <Text variant="emphasis" align={align}>
            {title}
          </Text>
          <Text variant="caption" tone="tertiary" align={align}>
            {caption}
          </Text>
        </View>
      </Animated.View>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', gap: t.space[2.5] },
  cell: { flex: 1 },
  option: { flexGrow: 1, alignItems: 'flex-start', gap: t.space[6], padding: t.space[4], borderRadius: t.radius.artTile, backgroundColor: t.colors.bg },
  drop: { height: t.size.photoDrop, alignItems: 'center', justifyContent: 'center', gap: t.space[3], borderWidth: t.size.radioBorder, borderColor: t.colors.border, borderStyle: 'dashed' },
}));
