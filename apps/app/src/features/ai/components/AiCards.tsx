// Cartões que acompanham a resposta do Glife (protótipo de 04/12/2026), no balão e na conversa: ação feita (com
// Desfazer e, depois, Refazer; tocar no cartão abre o item feito), um número (gasto do mês, com barra do orçamento) ou uma lista (agenda do dia).
import type { AiDisplay, AiIcon } from '@glife/domain/ai';
import { AlarmClock, BookOpen, CalendarDays, MessageCircle, NotebookPen, Redo2, Undo2, Wallet, type LucideIcon } from 'lucide-react-native';
import { router, type Href } from 'expo-router';
import { Fragment, useCallback } from 'react';
import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { useOpenTarget } from '@/features/links';
import { Button, ModuleIcon, ProgressBar, Text, makeStyles, usePress, type ModuleKey, usePane } from '@/shared/ui';

import type { AiActionEntry } from '../executor';
import { actionTarget } from './actionTarget';
import type { QuickCard } from './quickReply';

const ICONS: Record<AiIcon, { icon: LucideIcon; module: ModuleKey }> = {
  chat: { icon: MessageCircle, module: 'ai' },
  wallet: { icon: Wallet, module: 'finance' },
  alarm: { icon: AlarmClock, module: 'reminders' },
  calendar: { icon: CalendarDays, module: 'agenda' },
  note: { icon: NotebookPen, module: 'notes' },
  book: { icon: BookOpen, module: 'bible' },
};

export const aiIcon = (icon: AiIcon) => ICONS[icon];

export interface AiCardProps {
  card: QuickCard;
  /** `sunken`: dentro do balão (fundo cinza); `raised`: na conversa (cartão branco) */
  surface: 'sunken' | 'raised';
  onUndo?: (entry: AiActionEntry) => void;
  onRedo?: (entry: AiActionEntry) => void;
  /** Avisado ao abrir o item do cartão (o balão se fecha para não cobrir a tela aberta). */
  onOpen?: () => void;
}

/** Na folha branca o cartão da resposta fica cinza. */
function useBox(surface: AiCardProps['surface']) {
  const s = useStyles();
  const { flat } = usePane();
  return surface === 'sunken' || flat ? s.sunken : s.raised;
}

function ActionCard({ display, entry, redoable = true, surface, onUndo, onRedo, onOpen }: { display: Extract<AiDisplay, { kind: 'action' }>; entry: AiActionEntry | null; redoable?: boolean; surface: AiCardProps['surface']; onUndo?: AiCardProps['onUndo']; onRedo?: AiCardProps['onRedo']; onOpen?: AiCardProps['onOpen'] }) {
  const s = useStyles();
  const box = useBox(surface);
  const undone = entry?.undone_at != null;
  const { icon, module } = aiIcon(display.module);
  const target = actionTarget(entry);
  const openTarget = useOpenTarget();
  const press = usePress(!target);
  const open = useCallback(() => {
    onOpen?.();
    if (target?.kind === 'item') void openTarget(target.type, target.id);
    else if (target) router.push(target.href as Href);
  }, [target, openTarget, onOpen]);
  const info = (
    <>
      <ModuleIcon icon={icon} module={module} />
      <View style={s.grow}>
        <Text variant="item" numberOfLines={1} style={undone ? s.strike : undefined}>
          {display.title}
        </Text>
        <Text variant="caption" tone="tertiary" numberOfLines={1}>
          {undone ? display.undone : display.meta}
        </Text>
      </View>
    </>
  );
  return (
    <View style={[s.action, box]}>
      {target ? (
        <Pressable style={s.grow} accessibilityRole="button" accessibilityLabel={`Abrir ${display.title}`} onPress={open} onPressIn={press.onPressIn} onPressOut={press.onPressOut}>
          <Animated.View style={[s.row, press.style]}>{info}</Animated.View>
        </Pressable>
      ) : (
        <View style={[s.row, s.grow, undone && s.faded]}>{info}</View>
      )}
      {entry ? (
        undone ? (
          redoable ? <Button label="Refazer" icon={Redo2} variant="secondary" size="sm" selfAlign="center" onPress={() => onRedo?.(entry)} /> : null
        ) : (
          <Button label="Desfazer" icon={Undo2} variant="secondary" size="sm" selfAlign="center" onPress={() => onUndo?.(entry)} />
        )
      ) : null}
    </View>
  );
}

function StatCard({ display, surface }: { display: Extract<AiDisplay, { kind: 'stat' }>; surface: AiCardProps['surface'] }) {
  const s = useStyles();
  const box = useBox(surface);
  const { icon, module } = aiIcon(display.module);
  return (
    <View style={[s.stat, box]}>
      <View style={s.row}>
        <ModuleIcon icon={icon} module={module} size="sm" />
        <Text variant="caption" tone="tertiary" numberOfLines={1} style={s.grow}>
          {display.label}
        </Text>
      </View>
      <Text variant="aiStat" numeric>
        {display.value}
      </Text>
      {display.ratio !== null && <ProgressBar value={display.ratio} tone="accent" label={display.caption} />}
      <Text variant="caption" tone="tertiary">
        {display.caption}
      </Text>
    </View>
  );
}

function ListCard({ display, surface }: { display: Extract<AiDisplay, { kind: 'list' }>; surface: AiCardProps['surface'] }) {
  const s = useStyles();
  const box = useBox(surface);
  if (!display.rows.length)
    return (
      <View style={[s.listRow, s.list, box]}>
        <Text variant="small" tone="tertiary">
          Nada marcado.
        </Text>
      </View>
    );
  return (
    <View style={[s.list, box]}>
      {display.rows.map((r, i) => {
        const { icon, module } = aiIcon(r.module);
        return (
          <Fragment key={`${i}-${r.time}-${r.title}`}>
            {i > 0 && <View style={s.divider} />}
            <View style={s.listRow}>
              <Text variant="chip" tone="accent" numeric style={s.time} numberOfLines={1}>
                {r.time}
              </Text>
              <Text variant="item" numberOfLines={1} style={s.grow}>
                {r.title}
              </Text>
              <ModuleIcon icon={icon} module={module} size="chip" />
            </View>
          </Fragment>
        );
      })}
    </View>
  );
}

export function AiCard({ card, surface, onUndo, onRedo, onOpen }: AiCardProps) {
  const { display } = card;
  if (display.kind === 'action') return <ActionCard display={display} entry={card.entry} redoable={card.redoable} surface={surface} onUndo={onUndo} onRedo={onRedo} onOpen={onOpen} />;
  if (display.kind === 'stat') return <StatCard display={display} surface={surface} />;
  return <ListCard display={display} surface={surface} />;
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space[3] },
  grow: { flex: 1, minWidth: t.space[0] },
  faded: { opacity: t.opacity.disabled },
  strike: { textDecorationLine: 'line-through' },
  sunken: { backgroundColor: t.colors.bg, borderRadius: t.radius.fieldLarge },
  raised: { backgroundColor: t.colors.card, borderRadius: t.radius.tile },
  action: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], padding: t.space[3] },
  stat: { gap: t.space[2.5], paddingHorizontal: t.space[4], paddingVertical: t.space[3.5] },
  list: { overflow: 'hidden' },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], minHeight: t.size.aiListRow, paddingVertical: t.space[2], paddingHorizontal: t.space[4] },
  time: { width: t.size.aiListTime },
  divider: { height: t.hairline, marginLeft: t.space[4], backgroundColor: t.colors.hairline },
}));
