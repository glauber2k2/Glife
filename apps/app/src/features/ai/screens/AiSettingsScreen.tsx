// Ajustes do Glife (/ia/ajustes, protótipo de 04/12/2026): Memória (lembrar das conversas, o que ele guardou com
// "Esquecer" e "Apagar toda a memória", ambos na hora com "Desfazer"), Jeito de responder (Direto, Equilibrado,
// Detalhado ou Personalizado, com texto de até 400) e Contexto (até 600, com ideias). Os textos salvam sozinhos;
// tudo sincroniza e vai junto em cada pedido ao Glife.
import { AI_STYLES, CONTEXT_MAX, CUSTOM_STYLE_MAX, type AiPreferences } from '@glife/domain/ai';
import type { Href } from 'expo-router';
import { Brain, Compass, SlidersHorizontal, Trash2, X } from 'lucide-react-native';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { BackHeader, Button, Card, Icon, Input, ModuleIcon, Screen, Switch, Text, makeStyles, useTheme, useToast, type ModuleKey, Columns, usePane } from '@/shared/ui';
import type { LucideIcon } from 'lucide-react-native';

import { IdeaChips } from '../components/IdeaChips';
import { StyleOption } from '../components/StyleOption';
import { useAiMemory } from '../hooks/useAiMemory';
import { useAiSettings } from '../hooks/useAiSettings';

const SAVE_DELAY = 700;
const CONTEXT_IDEAS = ['Minha rotina', 'Meus objetivos', 'Como prefiro ser lembrado'];
const STYLE_IDEAS = ['Respostas em tópicos', 'Sem emoji', 'Sempre com próximo passo'];

/** Texto que salva sozinho 700 ms depois da última letra (e ao sair da tela). */
function useAutosave(initial: string, save: (value: string) => Promise<unknown>) {
  const [value, setValue] = useState(initial);
  const [saved, setSaved] = useState(true);
  const pending = useRef<{ value: string; timer: ReturnType<typeof setTimeout> } | null>(null);
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  });
  const flush = () => {
    const p = pending.current;
    if (!p) return;
    clearTimeout(p.timer);
    pending.current = null;
    void saveRef.current(p.value).then(() => setSaved(true));
  };
  useEffect(() => () => flush(), []); // grava o que faltou ao sair
  const change = (next: string) => {
    setValue(next);
    setSaved(false);
    if (pending.current) clearTimeout(pending.current.timer);
    pending.current = { value: next, timer: setTimeout(flush, SAVE_DELAY) };
  };
  return { value, change, saved };
}

const appendIdea = (current: string, idea: string, max: number) => {
  const c = current.trim();
  return ((c ? c + (/[.!?]$/.test(c) ? ' ' : '. ') : '') + idea + '.').slice(0, max);
};

function GroupHead({ icon, module, title, subtitle }: { icon: LucideIcon; module: ModuleKey; title: string; subtitle: string }) {
  const s = useStyles();
  const { flat } = usePane();
  return (
    <View style={[s.head, flat && s.bleed]}>
      <ModuleIcon icon={icon} module={module} size="sm" />
      <View style={s.headTexts}>
        <Text variant="stat" accessibilityRole="header">
          {title}
        </Text>
        <Text variant="caption" tone="tertiary">
          {subtitle}
        </Text>
      </View>
    </View>
  );
}

function Group({ children }: { children: ReactNode }) {
  const s = useStyles();
  return <View style={s.group}>{children}</View>;
}

function SavedLine({ saved, empty, emptyText, count }: { saved: boolean; empty?: boolean; emptyText?: string; count: string }) {
  const s = useStyles();
  return (
    <View style={s.saved}>
      <Text variant="caption" tone="tertiary" style={s.grow} accessibilityLiveRegion="polite">
        {!saved ? 'Salvando…' : empty && emptyText ? emptyText : 'Salvo automaticamente'}
      </Text>
      <Text variant="caption" tone="tertiary">
        {count}
      </Text>
    </View>
  );
}

function SettingsForm({ settings, update }: { settings: AiPreferences; update: (patch: Partial<AiPreferences>) => Promise<unknown> }) {
  const { flat } = usePane();
  const s = useStyles();
  const t = useTheme();
  const toast = useToast();
  const memory = useAiMemory();
  const custom = useAutosave(settings.customStyle, (customStyle) => update({ customStyle }));
  const context = useAutosave(settings.context, (value) => update({ context: value }));
  const fail = () => toast({ message: 'Não deu para salvar no aparelho. Tente de novo.' });

  const toggleMemory = (on: boolean) =>
    void update({ memoryEnabled: on }).then(() => toast({ message: on ? 'Memória ligada' : 'Memória desligada' }), fail);
  const forget = (id: string) =>
    void memory.forget(id).then(
      () => toast({ message: 'Esqueci isso', actionLabel: 'Desfazer', onAction: () => void memory.restore([id]).catch(fail) }),
      fail,
    );
  const forgetAll = () =>
    void memory.forgetAll().then(
      (ids) => toast({ message: 'Memória apagada', actionLabel: 'Desfazer', onAction: () => void memory.restore(ids).catch(fail) }),
      fail,
    );
  const memories = memory.memories ?? [];
  const count = memories.length;

  return (
    <Columns
      variant="equal"
      side={
        <>
      <Group>
        <GroupHead icon={SlidersHorizontal} module="agenda" title="Jeito de responder" subtitle="Escolha como o Glife conversa com você" />
        <View style={s.options} accessibilityRole="radiogroup" accessibilityLabel="Jeito de responder">
          {AI_STYLES.map((o) => (
            <StyleOption key={o.id} title={o.title} description={o.description} example={o.example || undefined} selected={settings.style === o.id} onPress={() => void update({ style: o.id }).catch(fail)} />
          ))}
        </View>
        {settings.style === 'custom' ? (
          <Card gap={t.space[2.5]}>
            <Text variant="small" tone="secondary">
              Descreva o jeito que você quer. O Glife segue isso em todas as respostas.
            </Text>
            <Input
              value={custom.value}
              onChangeText={(v) => custom.change(v.slice(0, CUSTOM_STYLE_MAX))}
              multiline
              maxLength={CUSTOM_STYLE_MAX}
              placeholder="Ex.: responda em tópicos curtos, sem emoji, e sempre termine com o próximo passo."
              accessibilityLabel="Jeito personalizado"
              style={s.area}
            />
            <IdeaChips ideas={STYLE_IDEAS} onAdd={(idea) => custom.change(appendIdea(custom.value, idea, CUSTOM_STYLE_MAX))} />
            <SavedLine saved={custom.saved} empty={!custom.value.trim()} emptyText="Escreva para o Glife usar este jeito" count={`${custom.value.length}/${CUSTOM_STYLE_MAX}`} />
          </Card>
        ) : null}
      </Group>

      <Group>
        <GroupHead icon={Compass} module="investments" title="Contexto" subtitle="O que o Glife deve levar em conta sempre" />
        <Card gap={t.space[2.5]}>
          <Text variant="small" tone="secondary">
            Conte sobre você, sua rotina e o que importa. Vale para todas as conversas.
          </Text>
          <Input
            value={context.value}
            onChangeText={(v) => context.change(v.slice(0, CONTEXT_MAX))}
            multiline
            maxLength={CONTEXT_MAX}
            placeholder="Ex.: sou cristão, recebo no dia 10 e prefiro lembretes de manhã."
            accessibilityLabel="Contexto"
            style={s.area}
          />
          <IdeaChips ideas={CONTEXT_IDEAS} onAdd={(idea) => context.change(`${context.value.trim() ? `${context.value.trim()}\n` : ''}${idea}: `.slice(0, CONTEXT_MAX))} />
          <SavedLine saved={context.saved} count={`${context.value.length}/${CONTEXT_MAX}`} />
        </Card>
      </Group>

      <Text variant="caption" tone="tertiary" align="center" style={s.foot}>
        O Glife só usa isso dentro do seu Glife. Você pode mudar ou apagar quando quiser.
      </Text>
        </>
      }
    >
      <Group>
        <GroupHead icon={Brain} module="ai" title="Memória" subtitle="O que o Glife guarda sobre você" />
        <Card padding="none" gap={0}>
          <View style={[s.switchRow, flat && s.bleed]}>
            <View style={s.grow}>
              <Text variant="item">Lembrar das conversas</Text>
              <Text variant="caption" tone="tertiary">
                {settings.memoryEnabled ? 'Ele guarda fatos úteis para te ajudar melhor' : 'Desligado: cada conversa começa do zero'}
              </Text>
            </View>
            <Switch value={settings.memoryEnabled} onChange={toggleMemory} label="Lembrar das conversas" />
          </View>
          {settings.memoryEnabled ? (
            <>
              <View style={[s.divider, flat && s.bleed]} />
              <Text variant="tag" tone="tertiary" style={[s.memCount, flat && s.bleed]}>
                {count ? (count === 1 ? '1 coisa guardada' : `${count} coisas guardadas`) : 'Memória vazia'}
              </Text>
              {memories.map((m, i) => (
                <View key={m.id}>
                  {i > 0 ? <View style={[s.divider, flat && s.bleed]} /> : null}
                  <View style={[s.memRow, flat && s.bleed]}>
                    <Text style={s.grow}>{m.text}</Text>
                    <Pressable onPress={() => forget(m.id)} accessibilityRole="button" accessibilityLabel={`Esquecer: ${m.text}`} hitSlop={t.touch.hitSlop} style={({ pressed }) => [s.memX, pressed && s.pressed]}>
                      <Icon icon={X} size={t.icon.small} color="textTertiary" />
                    </Pressable>
                  </View>
                </View>
              ))}
              {count === 0 ? (
                <Text tone="tertiary" variant="small" style={[s.memEmpty, flat && s.bleed]}>
                  Nada guardado ainda. Diga “lembra que…” numa conversa e eu guardo aqui.
                </Text>
              ) : null}
              <View style={[s.wipe, flat && s.bleed]}>
                <Button label="Apagar toda a memória" icon={Trash2} variant="danger" size="sm" selfAlign="center" disabled={count === 0} onPress={forgetAll} />
              </View>
            </>
          ) : null}
        </Card>
      </Group>
    </Columns>
  );
}

export function AiSettingsScreen() {
  const { settings, loaded, update } = useAiSettings();
  return (
    <Screen gap={useTheme().space[7]} header={<BackHeader title="Ajustes do Glife" subtitle="Memória, jeito e contexto" fallback={'/ia' as Href} />}>
      {loaded ? <SettingsForm settings={settings} update={update} /> : null}
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  group: { gap: t.space[3] },
  head: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], paddingHorizontal: t.space[1] },
  headTexts: { flex: 1, minWidth: 0, gap: t.hairline },
  grow: { flex: 1, minWidth: 0 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], minHeight: t.size.navRow, paddingVertical: t.space[3], paddingHorizontal: t.space[4] },
  bleed: { paddingHorizontal: t.space[0], paddingLeft: t.space[0], paddingRight: t.space[0], marginHorizontal: t.space[0] },
  divider: { height: t.hairline, backgroundColor: t.colors.hairline, marginHorizontal: t.space[4] },
  memCount: { paddingTop: t.space[3.5], paddingBottom: t.space[1.5], paddingHorizontal: t.space[4] },
  memRow: { flexDirection: 'row', alignItems: 'center', gap: t.space[2], minHeight: t.size.navRow, paddingVertical: t.space[2], paddingLeft: t.space[4], paddingRight: t.space[2] },
  memX: { width: t.space[10], height: t.space[10], borderRadius: t.radius.full, alignItems: 'center', justifyContent: 'center' },
  memEmpty: { paddingHorizontal: t.space[4], paddingBottom: t.space[2] },
  wipe: { flexDirection: 'row', paddingHorizontal: t.space[4], paddingTop: t.space[2], paddingBottom: t.space[4] },
  pressed: { opacity: t.opacity.pressed },
  options: { gap: t.space[2] },
  area: { minHeight: t.glife.settingsArea },
  saved: { flexDirection: 'row', alignItems: 'center', gap: t.space[2] },
  foot: { paddingHorizontal: t.space[1] },
}));
