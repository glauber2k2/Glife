// Conversas antigas com o Glife (/ia/conversas, protótipo de 04/12/2026): busca, grupos (Hoje, Ontem, Esta semana,
// meses), a conversa aberta marcada "Atual"; tocar reabre a conversa, o lápis começa outra e a engrenagem abre os
// Ajustes do Glife. A lista vem do SQLite do aparelho e sincroniza pelo PowerSync.
import { groupConversations, searchConversations, type AiConversation } from '@glife/domain/ai';
import { localNow } from '@glife/domain/time';
import { router, type Href } from 'expo-router';
import { Plus, Settings2, SquarePen } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { aiContext } from '@/shared/lib/aiPrompt';
import { useSplit } from '@/shared/navigation/Split';
import { goBackOr } from '@/shared/navigation/backNavigation';
import { BackHeader, IconButton, ListGroup, ModuleIcon, Screen, SearchField, Section, Tag, Text, makeStyles, usePress, useTheme, Button, usePane } from '@/shared/ui';

import { useAiChat } from '../AiChatProvider';
import { aiIcon } from '../components/AiCards';
import { conversationTime } from '../components/chatLabels';
import { useConversations } from '../hooks/useConversations';

function ConversationRow({ item, current, time, onPress }: { item: AiConversation; current: boolean; selected?: boolean; time: string; onPress: () => void }) {
  const s = useStyles();
  const loose = usePane().kind === 'list';
  const press = usePress();
  const { icon, module } = aiIcon(item.icon);
  return (
    <Pressable onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut} accessibilityRole="button" accessibilityLabel={`${item.title}, ${time}${current ? ', atual' : ''}`}>
      <Animated.View style={[s.row, loose && s.rowPane, press.style]}>
        {!loose && <ModuleIcon icon={icon} module={module} />}
        <View style={s.texts}>
          <View style={s.titleLine}>
            <Text variant="item" numberOfLines={1} style={s.title}>
              {item.title}
            </Text>
            {current && !loose ? <Tag label="Atual" tone="tonal" /> : null}
          </View>
          <Text variant="caption" tone="tertiary" numberOfLines={1}>
            {item.preview}
          </Text>
        </View>
        <Text variant="caption" tone="tertiary" style={s.time}>
          {time}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

export function AiHistoryScreen() {
  const s = useStyles();
  const t = useTheme();
  const chat = useAiChat();
  const list = useConversations().list ?? [];
  const [query, setQuery] = useState('');
  const today = localNow().date;
  const groups = groupConversations(searchConversations(list, query), today);
  const count = list.length === 1 ? '1 conversa com o Glife' : `${list.length} conversas com o Glife`;

  const split = useSplit('ai');
  const back = () => {
    if (!split) goBackOr('/ia' as Href);
  };
  const startNew = () => {
    chat.newConversation();
    back();
  };
  const open = (id: string) => {
    if (id !== chat.conversationId) {
      // conversa antiga não herda o assunto (nem o tópico) de outra tela
      aiContext.set(null);
      void chat.open(id);
    }
    back();
  };

  return (
    <Screen
      header={
        <BackHeader
          title="Conversas"
          subtitle={split ? 'Glife IA' : count}
          fallback={(split ? '/' : '/ia') as Href}
          right={
            <>
              <IconButton icon={Settings2} label="Ajustes do Glife" onPress={() => router.push('/ia/ajustes' as Href)} />
              {!split && (
              <IconButton
                icon={SquarePen}
                label="Nova conversa"
                onPress={startNew}
              />
              )}
            </>
          }
        />
      }
      footer={split ? <Button label="Nova conversa" icon={Plus} onPress={startNew} /> : undefined}
    >
      <SearchField value={query} onChangeText={setQuery} placeholder="Buscar nas conversas" shape="field" clearable />
      {groups.map((g) => (
        <Section key={g.label} title={g.label}>
          <ListGroup inset={split ? t.space[0] : t.size.rowInsetIcon}>
            {g.items.map((c) => (
              <ConversationRow key={c.id} item={c} current={c.id === chat.conversationId} selected={split ? c.id === chat.conversationId : undefined} time={conversationTime(c.last_message_at, today)} onPress={() => open(c.id)} />
            ))}
          </ListGroup>
        </Section>
      ))}
      {groups.length === 0 ? (
        <Text tone="tertiary" align="center" style={s.none}>
          {query.trim() ? `Nenhuma conversa com “${query.trim()}”` : 'Nenhuma conversa ainda. Peça algo ao Glife e ela aparece aqui.'}
        </Text>
      ) : null}
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], minHeight: t.size.aiConversationRow, paddingVertical: t.space[3] },
  rowPane: { minHeight: t.space[0], paddingVertical: t.space[1.5] },
  texts: { flex: 1, minWidth: 0, gap: t.space[0.5] },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: t.space[1.5], minWidth: 0 },
  title: { flexShrink: 1 },
  time: { alignSelf: 'flex-start', paddingTop: t.space[0.5] },
  none: { paddingVertical: t.space[8], paddingHorizontal: t.space[4] },
}));
