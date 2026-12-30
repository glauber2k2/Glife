import type { MediaItem } from '@glife/domain/gallery';
import { Image } from 'expo-image';
import { CloudOff, ImageOff } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { Icon, makeStyles, useReduceMotion, useTheme } from '@/shared/ui';

import type { Variant } from '../data/mediaFilesCore';
import { usePhotoUri } from '../hooks/usePhotoUri';

export interface PhotoImageProps {
  media: MediaItem;
  variant: Variant;
  fit?: 'cover' | 'contain';
  /** fundo desfocado atrás da foto aberta */
  blur?: number;
  /** sem ícone quando a imagem não está disponível (outra camada já mostra) */
  quiet?: boolean;
}

/** A imagem de uma foto, do aparelho ou da nuvem, ocupando todo o espaço do pai. */
export function PhotoImage({ media, variant, fit = 'cover', blur, quiet }: PhotoImageProps) {
  const s = useStyles();
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const { state, uri, onError } = usePhotoUri(media, variant);
  if (state === 'ready') {
    return <Image source={uri} contentFit={fit} blurRadius={blur} transition={reduceMotion ? 0 : t.motion.standard} onError={onError} accessible={false} draggable={false} style={StyleSheet.absoluteFill} />;
  }
  if (state === 'loading' || quiet) return null;
  return (
    <View style={s.empty}>
      <Icon icon={state === 'offline' ? CloudOff : ImageOff} color="textTertiary" />
    </View>
  );
}

const useStyles = makeStyles(() => ({ empty: { flex: 1, alignItems: 'center', justifyContent: 'center' } }));
