import type { MediaItem } from '@glife/domain/gallery';
import { X } from 'lucide-react-native';
import { Modal, View } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { IconButton, Text, makeStyles, useReduceMotion, useTheme } from '@/shared/ui';

import { photoHeading } from '../data/photoText';
import { PhotoImage } from './PhotoImage';

/** A foto na tela toda. Toque, X, Esc ou voltar fecha; dois dedos ampliam. */
export function FullPhoto({ media, visible, onClose }: { media: MediaItem; visible: boolean; onClose: () => void }) {
  const reduceMotion = useReduceMotion();
  return (
    <Modal visible={visible} transparent animationType={reduceMotion ? 'none' : 'fade'} onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <Content media={media} onClose={onClose} />
    </Modal>
  );
}

function Content({ media, onClose }: { media: MediaItem; onClose: () => void }) {
  const s = useStyles();
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { title, subtitle } = photoHeading(media);
  const scale = useSharedValue(1);
  const from = useSharedValue(1);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);
  const max = t.size.photoZoom;
  const spring = t.spring.standard;

  const pinch = Gesture.Pinch()
    .onStart(() => {
      from.set(scale.get());
    })
    .onUpdate((e) => {
      scale.set(Math.min(max, Math.max(1, from.get() * e.scale)));
    })
    .onEnd(() => {
      if (scale.get() > 1) return;
      x.set(withSpring(0, spring));
      y.set(withSpring(0, spring));
    });
  const pan = Gesture.Pan()
    .averageTouches(true)
    .onStart(() => {
      startX.set(x.get());
      startY.set(y.get());
    })
    .onUpdate((e) => {
      if (scale.get() <= 1) return;
      x.set(startX.get() + e.translationX);
      y.set(startY.get() + e.translationY);
    });
  const tap = Gesture.Tap().onEnd(() => {
    if (scale.get() <= 1) scheduleOnRN(onClose);
    else {
      scale.set(withSpring(1, spring));
      x.set(withSpring(0, spring));
      y.set(withSpring(0, spring));
    }
  });
  const photo = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }, { translateY: y.get() }, { scale: scale.get() }] }));
  return (
    <GestureHandlerRootView style={s.root}>
      <GestureDetector gesture={Gesture.Exclusive(Gesture.Simultaneous(pinch, pan), tap)}>
        <View style={s.fill} accessible accessibilityRole="image" accessibilityLabel={`${title}, ${subtitle}`}>
          <Animated.View style={[s.fill, photo]}>
            <PhotoImage media={media} variant="thumb" fit="contain" quiet />
            <PhotoImage media={media} variant="photo" fit="contain" quiet />
          </Animated.View>
        </View>
      </GestureDetector>
      <View style={[s.close, { top: insets.top + t.space[4] }]}>
        <IconButton icon={X} label="Fechar" variant="onInverse" onPress={onClose} />
      </View>
      {!!media.caption && (
        <View pointerEvents="none" style={[s.caption, { paddingBottom: insets.bottom + t.space[6] }]}>
          <Text variant="body" align="center" style={s.captionText}>
            {media.caption}
          </Text>
        </View>
      )}
    </GestureHandlerRootView>
  );
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1, backgroundColor: t.colors.photoFull },
  fill: { flex: 1 },
  close: { position: 'absolute', right: t.space[5] },
  caption: { position: 'absolute', left: t.space[0], right: t.space[0], bottom: t.space[0], paddingTop: t.space[4], paddingHorizontal: t.space[6], backgroundColor: t.colors.photoVeil },
  captionText: { color: t.colors.onPhoto },
}));
