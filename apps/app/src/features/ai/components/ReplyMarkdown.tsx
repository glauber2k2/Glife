import { useMemo } from 'react';
import { Linking, View } from 'react-native';

import { parseMarkdown, type Inline } from '@/shared/lib/markdown';
import { Text, makeStyles } from '@/shared/ui';

/**
 * Resposta do Glife em Markdown: **negrito**, *itálico*, listas, títulos, citações, `código` e links.
 * Tudo vira componentes de texto (nunca HTML), na mesma voz `aiReply` do balão. [[vínculos]] aparecem só como texto.
 */
export function ReplyMarkdown({ markdown }: { markdown: string }) {
  const s = useStyles();
  const blocks = useMemo(() => parseMarkdown(markdown), [markdown]);

  const inline = (parts: Inline[]) =>
    parts.map((p, i) => {
      if (p.type === 'code') return <Text key={i} variant="aiReply" style={s.code}>{p.text}</Text>;
      if (p.type === 'link') {
        return (
          <Text key={i} variant="aiReply" tone="accent" style={s.link} accessibilityRole="link" onPress={() => void Linking.openURL(p.url)}>
            {p.text}
          </Text>
        );
      }
      if (p.type === 'text' || p.type === 'wikilink') return p.text;
      return <Text key={i} variant="aiReply" style={s[p.type]}>{p.text}</Text>;
    });

  return (
    <View style={s.root}>
      {blocks.map((b, i) => {
        switch (b.type) {
          case 'code':
            return <Text key={i} variant="aiReply" style={s.code}>{b.text || ' '}</Text>;
          case 'heading':
            return (
              <Text key={i} variant="aiReply" accessibilityRole="header" style={s.bold}>
                {inline(b.inline)}
              </Text>
            );
          case 'list':
            return (
              <View key={i} style={s.list}>
                {b.items.map((item, j) => (
                  <View key={j} style={s.item}>
                    <Text variant="aiReply" tone="tertiary" numeric>
                      {b.ordered ? `${j + 1}.` : '•'}
                    </Text>
                    <Text variant="aiReply" style={s.itemText}>{inline(item)}</Text>
                  </View>
                ))}
              </View>
            );
          case 'quote':
            return (
              <View key={i} style={s.quote}>
                <Text variant="aiReply" tone="secondary">{inline(b.inline)}</Text>
                {b.cite && <Text variant="aiReply" tone="accent">{b.cite}</Text>}
              </View>
            );
          default:
            return <Text key={i} variant="aiReply">{inline(b.inline)}</Text>;
        }
      })}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: { gap: t.space[2] },
  bold: { fontFamily: t.type.button.font },
  italic: { fontStyle: 'italic' },
  underline: { textDecorationLine: 'underline' },
  strike: { textDecorationLine: 'line-through', color: t.colors.textSecondary },
  highlight: { backgroundColor: t.colors.highlight.yellow },
  code: { fontFamily: t.type.mono.font },
  link: { textDecorationLine: 'underline' },
  list: { gap: t.space[1] },
  item: { flexDirection: 'row', gap: t.space[2] },
  itemText: { flex: 1 },
  quote: { paddingLeft: t.space[3], borderLeftWidth: t.space[0.5] + t.hairline, borderLeftColor: t.colors.accentSoft, gap: t.space[1] },
}));
