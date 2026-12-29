// Folha "Criar" do layout padrão: o + da barra de abas abre (nunca navega) e gira 45° virando um X. Seis atalhos
// de criação em grade de 3 e a pílula da Glife IA ("Escreva ou fale, eu organizo…").
import { router, type Href } from 'expo-router';
import { AlarmClock, ArrowUp, CalendarCheck, Mic, Plus, Salad, ShoppingBasket, Sparkles, StickyNote, Wallet, type LucideIcon } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, ModuleIcon, Sheet, Text, makeStyles, noFocusRing, usePress, useFrame, useReduceMotion, useTheme, type ModuleKey } from '../ui';

import { askGlifeAi, AI_MESSAGE_MAX } from './askGlifeAi';

interface CreateOption {
  label: string;
  icon: LucideIcon;
  module: ModuleKey;
  href: Href;
}

/** Rotas de criação de cada módulo (só endereços: a barra não conhece as features). */
export const CREATE_OPTIONS: readonly CreateOption[] = [
  { label: 'Nota', icon: StickyNote, module: 'notes', href: '/nota/nova' },
  { label: 'Lembrete', icon: AlarmClock, module: 'reminders', href: '/agenda/lembrete/novo' },
  { label: 'Evento', icon: CalendarCheck, module: 'agenda', href: '/agenda/evento/novo' },
  { label: 'Gasto', icon: Wallet, module: 'finance', href: '/financas?novo=1' as Href },
  { label: 'Compra', icon: ShoppingBasket, module: 'shopping', href: '/financas/compras' },
  { label: 'Refeição', icon: Salad, module: 'diet', href: '/dieta/registro/novo' },
];

export function CreateSheet({ visible, onClose: close }: { visible: boolean; onClose: () => void }) {
  const s = useStyles();
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { wide } = useFrame();
  const [text, setText] = useState('');
  // Fechar limpa o que foi escrito (a próxima abertura começa vazia).
  const onClose = () => {
    setText('');
    close();
  };

  const go = (href: Href) => {
    onClose();
    router.push(href);
  };
  const ask = () => {
    const typed = text.trim();
    onClose();
    if (typed) askGlifeAi(typed);
    else router.navigate('/ia');
  };
  // A folha deixa a barra de abas à mostra: o X fica no lugar do +.
  const barTop = t.layout.tabBarBottom + t.size.tabBar;

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="Criar"
      aside="O que você quer guardar?"
      bottomSpace={wide ? undefined : barTop}
      overlay={
        wide ? undefined : <View pointerEvents="box-none" style={[s.closeHost, { bottom: t.layout.tabBarBottom + insets.bottom }]}>
          <PlusButton open onPress={onClose} label="Fechar" />
        </View>
      }
    >
      <View style={s.grid}>
        {CREATE_OPTIONS.map((o) => (
          <Option key={o.label} option={o} onPress={() => go(o.href)} />
        ))}
      </View>
      <View style={s.ask}>
        <Icon icon={Sparkles} color="tonalInk" />
        <TextInput
          accessibilityLabel="Escreva para a Glife IA"
          placeholder="Escreva ou fale, eu organizo…"
          placeholderTextColor={t.colors.tonalInk}
          value={text}
          onChangeText={setText}
          maxLength={AI_MESSAGE_MAX}
          returnKeyType="send"
          onSubmitEditing={ask}
          style={[s.askInput, noFocusRing]}
        />
        <Pressable accessibilityRole="button" accessibilityLabel={text.trim() ? 'Enviar para a Glife IA' : 'Falar com a Glife IA'} onPress={ask} style={s.askButton}>
          <Icon icon={text.trim() ? ArrowUp : Mic} size={t.icon.size - t.space[0.5]} color="onAccent" />
        </Pressable>
      </View>
    </Sheet>
  );
}

function Option({ option, onPress }: { option: CreateOption; onPress: () => void }) {
  const s = useStyles();
  const press = usePress();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Criar ${option.label.toLowerCase()}`} onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut} style={s.cell}>
      <Animated.View style={[s.option, press.style]}>
        <ModuleIcon icon={option.icon} module={option.module} />
        <Text variant="chip" numberOfLines={1}>
          {option.label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

/** O + cobalto (52, r18): gira 45° e vira X quando a folha Criar está aberta. */
export function PlusButton({ open, onPress, label }: { open: boolean; onPress: () => void; label?: string }) {
  const s = useStyles();
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const press = usePress();
  // Começa no +: o X da folha entra girando junto com ela.
  const turn = useSharedValue(0);
  useEffect(() => {
    const to = open ? 1 : 0;
    turn.set(reduceMotion ? to : withTiming(to, { duration: t.motion.standard }));
  }, [open, turn, reduceMotion, t]);
  const iconStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.get() * 45}deg` }] }));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label ?? 'Criar'}
      accessibilityState={{ expanded: open }}
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
    >
      <Animated.View style={[s.fab, press.style]}>
        <Animated.View style={iconStyle}>
          <Icon icon={Plus} size={t.icon.large} color="onAccent" />
        </Animated.View>
      </Animated.View>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
  cell: { flexGrow: 1, flexBasis: '30%' },
  option: {
    alignItems: 'center',
    gap: t.space[2],
    paddingTop: t.space[3.5],
    paddingBottom: t.space[3],
    paddingHorizontal: t.space[1.5],
    borderRadius: t.radius.tile,
    backgroundColor: t.colors.bg,
  },
  ask: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[2.5],
    height: t.size.button,
    paddingLeft: t.space[4.5],
    paddingRight: t.space[2],
    borderRadius: t.radius.full,
    backgroundColor: t.colors.tonal,
  },
  askInput: { flex: 1, minWidth: 0, color: t.colors.tonalInk, fontFamily: t.type.body.font, fontSize: t.type.item.fontSize, paddingVertical: t.space[0] },
  askButton: {
    width: t.size.buttonSmall,
    height: t.size.buttonSmall,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeHost: { position: 'absolute', left: t.space[0], right: t.space[0], height: t.size.tabBar, alignItems: 'center', justifyContent: 'center' },
  fab: {
    width: t.size.fab,
    height: t.size.fab,
    borderRadius: t.radius.fieldLarge,
    backgroundColor: t.colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: t.colors.shadow.fab,
  },
}));
