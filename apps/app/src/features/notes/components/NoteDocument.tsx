import { NOTE_BODY_MAX } from '@glife/domain/notes';
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentRef, type RefObject } from 'react';
import { Platform, TextInput, View, type TextInputProps } from 'react-native';

import { Text, makeStyles, noFocusRing, useTheme } from '@/shared/ui';

import { documentBlocks, type BlockSession, type DocumentBlock } from './documentBlocks';
import { editorLineHeight } from './editorLineHeight';
import { MarkdownView } from './MarkdownView';

interface Props {
  body: string;
  value: string;
  sourceMode: boolean;
  session: BlockSession | null;
  onBegin: (offset: number) => void;
  onWikilink: (target: string) => void;
  inputRef: RefObject<ComponentRef<typeof TextInput> | null>;
  inputProps: Pick<TextInputProps, 'onChange' | 'onFocus' | 'onBlur' | 'onSelectionChange' | 'selection' | 'onKeyPress'>;
}

const RenderedBlock = memo(function RenderedBlock({ block, offset, onBegin, onWikilink }: {
  block: DocumentBlock;
  offset: number;
  onBegin: Props['onBegin'];
  onWikilink: Props['onWikilink'];
}) {
  const onEdit = () => onBegin(offset);
  if (!block.source.trim()) return <Text tone="tertiary" onPress={onEdit}>Comece a escrever.</Text>;
  return <MarkdownView markdown={block.source} onEdit={onEdit} onWikilink={onWikilink} />;
});

/** Uma única área de rolagem, inclusive se um único parágrafo ocupar várias telas. */
function DocumentInput({ value, sourceMode, inputProps, inputRef, maxLength }: Pick<Props, 'value' | 'sourceMode' | 'inputProps' | 'inputRef'> & { maxLength: number }) {
  const t = useTheme();
  const s = useStyles();
  const [height, setHeight] = useState<number>();
  const measure = useRef<(() => void) | null>(null);
  useLayoutEffect(() => {
    if (Platform.OS !== 'web') return;
    const node = inputRef.current as unknown as HTMLTextAreaElement;
    if (CSS.supports('field-sizing', 'content')) {
      node.style.setProperty('field-sizing', 'content');
      return;
    }
    // Navegadores anteriores a field-sizing. Remede também se a largura mudar.
    const fit = () => {
      node.style.height = 'auto';
      node.style.height = `${node.scrollHeight}px`;
    };
    measure.current = fit;
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(node.parentElement!);
    return () => { observer.disconnect(); measure.current = null; };
  }, [inputRef]);
  useLayoutEffect(() => measure.current?.(), [value]);
  useEffect(() => {
    if (!sourceMode) inputRef.current?.focus();
  }, [inputRef, sourceMode]);
  return (
    <TextInput
      {...inputProps}
      ref={inputRef}
      value={value}
      accessibilityLabel={sourceMode ? 'Markdown integral' : 'Texto do bloco'}
      placeholder="Comece a escrever."
      placeholderTextColor={t.colors.textTertiary}
      selectionColor={t.colors.accent}
      maxLength={maxLength}
      multiline
      numberOfLines={Platform.OS === 'web' ? 1 : undefined}
      scrollEnabled={false}
      textAlignVertical="top"
      onContentSizeChange={Platform.OS === 'web' ? undefined : ({ nativeEvent }) => {
        const next = Math.ceil(nativeEvent.contentSize.height);
        setHeight((current) => current === next ? current : next);
      }}
      style={[s.input, sourceMode && s.source, height !== undefined && { height }, noFocusRing]}
    />
  );
}

export function NoteDocument({ body, session, sourceMode, onBegin, onWikilink, ...input }: Props) {
  const s = useStyles();
  // Congela os vizinhos durante a digitação. Novas quebras do bloco só o dividem ao concluir.
  const snapshot = session?.blocks;
  const blocks = useMemo(() => {
    if (snapshot) return snapshot;
    if (sourceMode) return [];
    const found = documentBlocks(body);
    return found.length ? found : [{ kind: 'paragraph' as const, start: 0, end: body.length, source: body }];
  }, [body, snapshot, sourceMode]);
  const field = <DocumentInput {...input} sourceMode={sourceMode} maxLength={NOTE_BODY_MAX - body.length + input.value.length} />;
  if (sourceMode) return field;
  const delta = session ? body.length - session.tailLength - session.blocks[session.index]!.end : 0;
  return (
    <View style={s.document}>
      {blocks.map((block, index) => (
        <View key={block.start}>
          {session?.index === index ? field : (
            <RenderedBlock block={block} offset={block.start + (session && index > session.index ? delta : 0)} onBegin={onBegin} onWikilink={onWikilink} />
          )}
        </View>
      ))}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  document: { gap: t.space[3] },
  input: {
    fontFamily: t.type.body.font, fontSize: t.type.body.fontSize,
    ...editorLineHeight(Math.round(t.type.body.fontSize * 1.6)),
    color: t.colors.text, padding: t.space[0], overflow: 'hidden',
  },
  source: { fontFamily: t.type.mono.font, fontSize: t.type.mono.fontSize },
}));
