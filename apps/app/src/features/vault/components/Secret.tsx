// Peças pequenas do cofre: letra do item, senha à mostra, campo de senha e a mensagem de erro.
import type { ItemContent } from '@glife/domain/vault';
import { CircleAlert, Eye, EyeOff, KeyRound, StickyNote, TriangleAlert } from 'lucide-react-native';
import { useState, type Ref } from 'react';
import { View, type TextInputInstance } from 'react-native';

import { Icon, IconButton, Input, ModuleIcon, Text, makeStyles, moduleColors, useSurface, useTheme, type InputProps } from '@/shared/ui';

/** Matiz estável pelo nome: o mesmo site tem sempre a mesma cor. */
export function nameHue(name: string): number {
  let sum = 0;
  for (const c of name.toLowerCase()) sum = (sum * 31 + c.codePointAt(0)!) % 360;
  return sum;
}

export function ItemIcon({ content }: { content: ItemContent | null }) {
  const s = useStyles();
  const t = useTheme();
  const onCard = useSurface() === 'card';
  if (!content) return <ModuleIcon icon={TriangleAlert} tone="neutral" />;
  if (content.kind === 'note') return <ModuleIcon icon={StickyNote} tone="neutral" />;
  const letter = [...content.name.trim()][0]?.toUpperCase();
  if (!letter) return <ModuleIcon icon={KeyRound} module="vault" />;
  return (
    <View style={[s.letter, onCard && s.letterOnCard]} aria-hidden importantForAccessibility="no-hide-descendants">
      <Text variant="button" style={{ color: moduleColors(nameHue(content.name), t.scheme).strong }}>
        {letter}
      </Text>
    </View>
  );
}

export const HIDDEN = '••••••••••••';

/** Números e símbolos em outra cor, para ler e digitar em outro lugar sem errar. `rest`: letras ainda girando, apagadas. */
export function SecretText({ value, rest }: { value: string; rest?: string }) {
  const parts = value.match(/\p{N}+|[\p{L}\p{M}]+|[^\p{L}\p{M}\p{N}]+/gu) ?? [];
  return (
    <Text variant="secret" selectable={false}>
      {parts.map((p, i) => (
        <Text key={i} variant="secret" tone={/^\p{N}/u.test(p) ? 'accent' : /^[\p{L}\p{M}]/u.test(p) ? 'primary' : 'warning'}>
          {p}
        </Text>
      ))}
      {!!rest && (
        <Text variant="secret" tone="quaternary">
          {rest}
        </Text>
      )}
    </Text>
  );
}

/** Campo de senha do cofre: nada de preenchimento automático, correção nem sugestão do teclado. */
export function SecretInput({ inputRef, shown, onToggle, ...rest }: Omit<InputProps, 'secureTextEntry' | 'trailing' | 'ref'> & { inputRef?: Ref<TextInputInstance>; shown?: boolean; onToggle?: (next: boolean) => void }) {
  const t = useTheme();
  const [own, setOwn] = useState(false);
  const visible = shown ?? own;
  return (
    <Input
      ref={inputRef}
      secureTextEntry={!visible}
      autoCapitalize="none"
      autoCorrect={false}
      spellCheck={false}
      autoComplete="off"
      importantForAutofill="no"
      textContentType="none"
      trailing={
        <IconButton
          icon={visible ? EyeOff : Eye}
          label={visible ? 'Esconder senha' : 'Mostrar senha'}
          variant="ghost"
          size={t.touch.minTarget}
          color="textTertiary"
          onPress={() => (onToggle ?? setOwn)(!visible)}
        />
      }
      {...rest}
    />
  );
}

export function Problem({ children }: { children: string }) {
  const s = useStyles();
  const t = useTheme();
  return (
    <View style={s.problem} accessibilityRole="alert" accessibilityLiveRegion="polite">
      <View style={s.problemIcon}>
        <Icon icon={CircleAlert} size={t.icon.small} color="danger" />
      </View>
      <Text variant="small" tone="danger" style={s.problemText}>
        {children}
      </Text>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  letter: { width: t.size.moduleIcon, height: t.size.moduleIcon, borderRadius: t.radius.icon, backgroundColor: t.colors.card, alignItems: 'center', justifyContent: 'center' },
  letterOnCard: { backgroundColor: t.colors.bg },
  problem: { flexDirection: 'row', alignItems: 'flex-start', gap: t.space[2] },
  problemIcon: { paddingTop: t.space[0.5] },
  problemText: { flex: 1 },
}));
