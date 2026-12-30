import { useIsFocused } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

import { Text, makeStyles, useTheme } from '@/shared/ui';

const carriesFiles = (data: DataTransfer | null) => !!data && [...data.types].includes('Files');

/** Soltar ou colar arquivos em qualquer ponto da janela adiciona à galeria; ao arrastar, a folha avisa onde soltar. */
export function FileDropZone({ onFiles }: { onFiles: (files: File[]) => void }) {
  const s = useStyles();
  const t = useTheme();
  const focused = useIsFocused();
  const [over, setOver] = useState(false);
  const send = useRef(onFiles);
  useEffect(() => {
    send.current = onFiles;
  });

  useEffect(() => {
    if (!focused) return;
    const onOver = (e: DragEvent) => {
      if (!carriesFiles(e.dataTransfer)) return;
      e.preventDefault();
      setOver(true);
    };
    // Sem destino: o ponteiro saiu da janela.
    const onLeave = (e: DragEvent) => !e.relatedTarget && setOver(false);
    const onDrop = (e: DragEvent) => {
      if (!carriesFiles(e.dataTransfer)) return;
      e.preventDefault();
      setOver(false);
      send.current([...e.dataTransfer!.files]);
    };
    const onPaste = (e: ClipboardEvent) => {
      const files = [...(e.clipboardData?.files ?? [])];
      if (!files.length || (e.target as HTMLElement | null)?.closest?.('input, textarea, [contenteditable="true"]')) return;
      e.preventDefault();
      send.current(files);
    };
    document.addEventListener('dragover', onOver);
    document.addEventListener('dragleave', onLeave);
    document.addEventListener('drop', onDrop);
    document.addEventListener('paste', onPaste);
    return () => {
      document.removeEventListener('dragover', onOver);
      document.removeEventListener('dragleave', onLeave);
      document.removeEventListener('drop', onDrop);
      document.removeEventListener('paste', onPaste);
      setOver(false);
    };
  }, [focused]);

  if (!over) return null;
  return (
    <Animated.View entering={FadeIn.duration(t.motion.tap)} exiting={FadeOut.duration(t.motion.tap)} style={s.cover} pointerEvents="none">
      <View style={s.veil} />
      <Text variant="heading" tone="tonal">
        Solte para adicionar
      </Text>
    </Animated.View>
  );
}

const useStyles = makeStyles((t) => ({
  cover: {
    position: 'absolute',
    top: t.pane.gap + t.space[2],
    left: t.pane.gap + t.space[2],
    right: t.pane.gap + t.space[2],
    bottom: t.pane.gap + t.space[2],
    zIndex: t.layer.float,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderRadius: t.radius.photoStage,
    borderWidth: t.size.selectedRing,
    borderStyle: 'dashed',
    borderColor: t.colors.accentInk,
  },
  veil: { position: 'absolute', top: t.space[0], left: t.space[0], right: t.space[0], bottom: t.space[0], backgroundColor: t.colors.tonal, opacity: t.opacity.veil },
}));
