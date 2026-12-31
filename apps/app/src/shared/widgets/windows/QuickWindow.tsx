// Janela de escrita que abre do widget, por cima da tela inicial: item da lista de compras ou captura. Grava na fila dos
// widgets, como os outros toques; o banco recebe quando o Glife estiver aberto.
import { SHOPPING_ITEM_NAME_MAX } from '@glife/domain/finance';
import { Check, Plus } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { BackHandler, View, type TextInputInstance } from 'react-native';
import { KeyboardController, KeyboardEvents } from 'react-native-keyboard-controller';

import { Alert, Button, Input, Sheet, Text, makeStyles, useTheme } from '@/shared/ui';

import { CAPTURE_MAX, type WidgetAction } from '../actions';
import type { QuickKind } from '../clicks';
import type { WidgetState } from '../store';

export interface QuickPorts {
  read: () => Promise<WidgetState>;
  /** false = sem conta aberta */
  act: (action: WidgetAction) => Promise<boolean>;
  newId: () => string;
}

/** Fechar sem guardar não perde o texto: volta enquanto o processo viver. */
const drafts: Record<QuickKind, string> = { compra: '', captura: '' };

const KEYBOARD_TRIES = 6;
const NO_SESSION = 'Abra o Glife e entre na sua conta para escrever por aqui.';
const NOT_SAVED = 'O armazenamento do aparelho não gravou. O texto continua aqui; tente de novo.';

export function QuickWindow({ kind, read, act, newId }: { kind: QuickKind } & QuickPorts) {
  const s = useStyles();
  const t = useTheme();
  const shopping = kind === 'compra';
  const [visible, setVisible] = useState(true);
  const [text, setText] = useState(drafts[kind]);
  const [list, setList] = useState<{ id: string; name: string } | null>(null);
  const [added, setAdded] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    read().then(
      ({ snapshot }) => {
        if (!active) return;
        setList(snapshot?.shopping?.list ?? null);
        if (!snapshot) setError(NO_SESSION);
        else if (shopping && !snapshot.shopping?.list) setError('Crie a primeira lista de compras no Glife.');
      },
      () => active && setError(NOT_SAVED),
    );
    return () => {
      active = false;
    };
  }, [read, shopping]);

  // O Android esconde o teclado quando a janela recebe o foco depois do campo, e não há aviso disso: pede de novo até
  // ele aparecer nesta janela (`isVisible` guarda o estado da anterior, se ela saiu com o teclado aberto). Com teclado
  // físico ele nunca aparece, daí o limite.
  const field = useRef<TextInputInstance>(null);
  useEffect(() => {
    let left = KEYBOARD_TRIES;
    let shown = false;
    const show = KeyboardEvents.addListener('keyboardDidShow', () => {
      shown = true;
    });
    const id = setInterval(() => {
      if (shown || left-- === 0) return clearInterval(id);
      if (field.current?.isFocused()) KeyboardController.setFocusTo('current');
      else field.current?.focus();
    }, t.motion.sheetIn);
    return () => {
      clearInterval(id);
      show.remove();
    };
  }, [t]);

  // A folha desce antes de a janela sair da tela.
  useEffect(() => {
    if (visible) return;
    const id = setTimeout(() => BackHandler.exitApp(), t.motion.sheetOut);
    return () => clearTimeout(id);
  }, [visible, t]);

  const edit = (next: string) => {
    drafts[kind] = next;
    setText(next);
  };

  async function save() {
    const value = text.trim();
    if (!value || saving || (shopping && !list)) return;
    setSaving(true);
    try {
      const action: WidgetAction = shopping ? { type: 'add', listId: list!.id, id: newId(), name: value } : { type: 'capture', id: newId(), text };
      if (!(await act(action))) return setError(NO_SESSION);
      setError(null);
      edit('');
      // Compras vêm em sequência: o campo fica aberto para o próximo item.
      if (shopping) setAdded((a) => [value, ...a]);
      else setVisible(false);
    } catch {
      setError(NOT_SAVED);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet visible={visible} onClose={() => setVisible(false)} title={shopping ? 'Adicionar à lista' : 'Capturar'} aside={shopping ? list?.name : 'Vai para a caixa de entrada'}>
      <Input
        ref={field}
        accessibilityLabel={shopping ? 'Nome do item' : 'Texto da captura'}
        placeholder={shopping ? 'Arroz, café, detergente…' : 'Escreva o que quiser guardar…'}
        value={text}
        onChangeText={edit}
        maxLength={shopping ? SHOPPING_ITEM_NAME_MAX : CAPTURE_MAX}
        {...(shopping ? { returnKeyType: 'done' as const, submitBehavior: 'submit' as const, onSubmitEditing: () => void save() } : { multiline: true, style: s.field })}
      />
      {error && <Alert tone="danger">{error}</Alert>}
      <View style={s.actions}>
        <Text variant="caption" tone="secondary" numberOfLines={2} style={s.grow} accessibilityLiveRegion="polite">
          {added.length ? `Na lista: ${added.join(', ')}` : ''}
        </Text>
        {shopping && added.length > 0 && <Button label="Pronto" variant="neutral" size="compact" selfAlign="center" onPress={() => setVisible(false)} />}
        <Button
          label={shopping ? 'Adicionar' : 'Guardar'}
          icon={shopping ? Plus : Check}
          size="compact"
          selfAlign="center"
          haptic
          disabled={!text.trim() || (shopping && !list)}
          loading={saving}
          onPress={() => void save()}
        />
      </View>
    </Sheet>
  );
}

const useStyles = makeStyles((t) => ({
  field: { minHeight: t.size.captureFieldMinHeight, paddingTop: t.space[3.5] },
  actions: { flexDirection: 'row', alignItems: 'center', gap: t.space[3] },
  grow: { flex: 1, minWidth: 0 },
}));
