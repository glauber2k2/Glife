// Lista de compras (protótipo v2, `is.lista`): adicionar no topo; "Falta comprar" em cima e, ao marcar, o risco corre
// e o item desce para "No carrinho" depois de 650 ms. Rodapé "Comprei · total" abre a folha da compra.
import { SHOPPING_ITEM_NAME_MAX, cartOf, listSummary, type ShoppingItem } from '@glife/domain/finance';
import { Pencil, Plus, RotateCcw, Shapes, ShoppingBag, Trash2 } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import Animated, { LinearTransition } from 'react-native-reanimated';

import { BackHeader, Button, EmptyState, IconButton, Input, ListGroup, OverflowMenu, Screen, SectionHeader, type OverflowMenuItem, makeStyles, riseIn, useReduceMotion, useTheme, useToast, Block, Columns, useFrame } from '@/shared/ui';
import { useDetailBack, useDetailId } from '@/shared/navigation/Split';

import { PurchaseSheet, type PurchaseDone } from '../components/PurchaseSheet';
import { dm, todayIso } from '../components/format';
import { useMoneyFormat } from '../hooks/useMoneyFormat';
import { ItemRow } from '../components/shoppingRows';
import { ItemEditSheet, ItemMenuSheet, ListSettingsSheet, type ItemChanges } from '../components/shoppingSheets';
import { useFinance } from '../hooks/FinanceData';
import { useShopping } from '../hooks/useShopping';

const warn = (what: string) => (e: unknown) => console.warn(what, e);

export function ShoppingListScreen() {
  const { money } = useMoneyFormat();
  const s = useStyles();
  const t = useTheme();
  const toast = useToast();
  const reduceMotion = useReduceMotion();
  const today = todayIso();
  const id = useDetailId();
  const back = useDetailBack('/financas/compras');
  const { wide } = useFrame();
  const { repos, data } = useFinance();
  const snap = useShopping();

  const [text, setText] = useState('');
  /** marcados há pouco: continuam em "Faltam" até o risco terminar */
  const [settling, setSettling] = useState<string[]>([]);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [editFor, setEditFor] = useState<string | null>(null);
  const [settings, setSettings] = useState(false);
  const [buying, setBuying] = useState(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const list = snap?.lists.find((l) => l.id === id) ?? null;
  if (!snap) return <Screen>{null}</Screen>;
  if (!list) {
    return (
      <Screen header={<BackHeader title="Lista" fallback="/financas/compras" />}>
        <EmptyState title="Lista não encontrada" message="Esta lista não existe mais." mood="pensando" />
      </Screen>
    );
  }

  const items = snap.items.filter((i) => i.list_id === list.id);
  const pending = items.filter((i) => !i.in_cart || settling.includes(i.id));
  const inCart = items.filter((i) => i.in_cart && !settling.includes(i.id));
  const cart = cartOf(items);
  const category = data?.categories.find((c) => c.id === list.category_id) ?? null;
  const eyebrow = [
    category?.name ?? 'Sem categoria',
    list.last_purchase_date ? (list.last_purchase_date === today ? 'comprado hoje' : `última compra ${dm(list.last_purchase_date)}`) : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const itemOf = (x: string | null) => (x ? (items.find((i) => i.id === x) ?? null) : null);
  const layout = reduceMotion ? undefined : LinearTransition.springify(t.spring.gentle.duration).dampingRatio(t.spring.gentle.dampingRatio);
  const entering = (i: number) => (reduceMotion ? undefined : riseIn(t.motion.enterOffset, t.motion.standard, i * t.motion.stagger));

  const add = () => {
    const name = text.trim();
    if (!name) return;
    setText('');
    repos.shopping.addItem(list.id, name.slice(0, SHOPPING_ITEM_NAME_MAX)).catch((e) => {
      warn('Falha ao adicionar o item')(e);
      setText(name);
      toast({ message: 'Não foi possível adicionar: o nome precisa ter de 1 a 120 caracteres.' });
    });
  };

  const toggle = (item: ShoppingItem) => {
    const next = !item.in_cart;
    if (next) {
      setSettling((ids) => [...ids, item.id]);
      timers.current.push(setTimeout(() => setSettling((ids) => ids.filter((x) => x !== item.id)), t.motion.collapseDelay));
    }
    repos.shopping.updateItem(item.id, { in_cart: next }).catch(warn('Falha ao marcar o item'));
  };

  const saveItem = async (item: ShoppingItem, c: ItemChanges) => {
    try {
      await repos.shopping.updateItem(item.id, c);
      setEditFor(null);
    } catch (e) {
      warn('Falha ao salvar o item')(e);
      toast({ message: 'Não foi possível salvar: confira o nome, a quantidade (1 a 999) e o preço.' });
    }
  };

  const removeItem = async (item: ShoppingItem) => {
    setMenuFor(null);
    try {
      await repos.shopping.removeItem(item.id);
      toast({
        message: 'Item excluído',
        actionLabel: 'Desfazer',
        onAction: () => void repos.shopping.restoreItem(item.id).catch(warn('Falha ao desfazer')),
      });
    } catch (e) {
      warn('Falha ao excluir o item')(e);
      toast({ message: 'Não foi possível excluir o item.' });
    }
  };

  const removeList = async () => {
    setSettings(false);
    try {
      const itemIds = await repos.shopping.removeList(list.id);
      back();
      toast({
        message: 'Lista excluída',
        actionLabel: 'Desfazer',
        onAction: () => void repos.shopping.restoreList(list.id, itemIds).catch(warn('Falha ao desfazer')),
      });
    } catch (e) {
      warn('Falha ao excluir a lista')(e);
      toast({ message: 'Não foi possível excluir a lista.' });
    }
  };

  const purchased = ({ receipt, cents }: PurchaseDone) => {
    setBuying(false);
    toast({
      message: `Gasto de ${money(cents)} registrado`,
      actionLabel: 'Desfazer',
      onAction: () => void repos.shopping.undoPurchase(receipt).catch(warn('Falha ao desfazer a compra')),
    });
  };

  const uncheckAll = async () => {
    try {
      const ids = await repos.shopping.uncheckAll(list.id);
      if (!ids.length) return;
      toast({
        message: ids.length === 1 ? '1 item fora do carrinho' : `${ids.length} itens fora do carrinho`,
        actionLabel: 'Desfazer',
        onAction: () => void repos.shopping.recheck(ids).catch(warn('Falha ao desfazer')),
      });
    } catch (e) {
      warn('Falha ao desmarcar os itens')(e);
      toast({ message: 'Não foi possível desmarcar os itens.' });
    }
  };
  const menu: OverflowMenuItem[] = [
    { label: 'Renomear lista', icon: Pencil, onPress: () => setSettings(true) },
    { label: 'Categoria do gasto', icon: Shapes, onPress: () => setSettings(true) },
    ...(inCart.length > 0 ? [{ label: 'Desmarcar tudo', icon: RotateCcw, onPress: () => void uncheckAll() }] : []),
    { label: 'Excluir lista', icon: Trash2, onPress: () => void removeList(), separated: true, destructive: true },
  ];
  const todoSum = listSummary(pending.filter((i) => !i.in_cart));
  const cartText = `${cart.approx ? '≈ ' : ''}${money(cart.totalCents)}`;
  const row = (item: ShoppingItem, i: number, checked: boolean) => (
    <Animated.View key={item.id} layout={layout} entering={entering(i)}>
      <ItemRow item={item} checked={checked} onToggle={() => toggle(item)} onEdit={() => setEditFor(item.id)} onMenu={() => setMenuFor(item.id)} />
    </Animated.View>
  );

  return (
    <Screen
      header={
        <BackHeader
          title={list.name}
          subtitle={eyebrow}
          fallback="/financas/compras"
          right={<OverflowMenu label="Mais opções da lista" items={menu} />}
        />
      }
      footer={
        <Button
          label={cart.count ? `Comprei · ${cartText}` : 'Comprei'}
          icon={ShoppingBag}
          haptic
          fullWidth
          disabled={cart.count === 0}
          onPress={() => setBuying(true)}
        />
      }
    >
      <View style={s.addRow}>
        <View style={s.flex}>
          <Input
            label="Adicionar item"
            value={text}
            onChangeText={setText}
            placeholder="Adicionar item…"
            onSubmitEditing={add}
            submitBehavior="submit"
            returnKeyType="done"
            maxLength={SHOPPING_ITEM_NAME_MAX}
          />
        </View>
        <IconButton icon={Plus} label="Adicionar" variant="accent" onPress={add} />
      </View>

      {items.length === 0 ? (
        <EmptyState title="Lista vazia" message="Digite acima e toque em + para adicionar." mood="feliz" />
      ) : (
        <>
          <Columns
            variant="equal"
            side={
              (wide || inCart.length > 0) && (
<Animated.View layout={layout}>
              <SectionHeader title="No carrinho" meta={cart.count ? cartText : undefined} />
              {inCart.length === 0 ? (
<EmptyState compact title="Carrinho vazio" message="Marque um item e ele vem para cá." />
) : (
<ListGroup>{inCart.map((item, i) => row(item, pending.length + i, true))}</ListGroup>
)}
            </Animated.View>
              )
            }
          >
          <Block>
            <SectionHeader title="Falta comprar" meta={todoSum.priced ? `${todoSum.approx ? '≈ ' : ''}${money(todoSum.totalCents)}` : todoSum.count ? undefined : 'nada faltando'} />
            {pending.length === 0 ? (
              <EmptyState compact title="Tudo no carrinho" message="Quando pagar, toque em Comprei e o gasto entra em Finanças." mood="feliz" />
            ) : (
              <ListGroup>{pending.map((item, i) => row(item, i, item.in_cart))}</ListGroup>
            )}
          </Block>
          </Columns>
        </>
      )}

      <PurchaseSheet list={buying ? list : null} items={items} today={today} onClose={() => setBuying(false)} onDone={purchased} />
      <ItemMenuSheet
        item={itemOf(menuFor)}
        listName={list.name}
        otherLists={snap.lists.filter((l) => l.id !== list.id)}
        countOf={(lid) => snap.items.filter((i) => i.list_id === lid).length}
        onClose={() => setMenuFor(null)}
        onEdit={(item) => {
          setMenuFor(null);
          setEditFor(item.id);
        }}
        onMove={(item, to) => {
          setMenuFor(null);
          repos.shopping
            .moveItem(item.id, to.id)
            .then(() => toast({ message: `Movido para ${to.name}` }))
            .catch((e) => {
              warn('Falha ao mover o item')(e);
              toast({ message: 'Não foi possível mover o item.' });
            });
        }}
        onToggleAlways={(item) => {
          setMenuFor(null);
          repos.shopping.updateItem(item.id, { always: !item.always }).catch(warn('Falha ao alterar o item'));
        }}
        onDelete={(item) => void removeItem(item)}
      />
      <ItemEditSheet item={itemOf(editFor)} onClose={() => setEditFor(null)} onSave={saveItem} />
      <ListSettingsSheet
        list={list}
        visible={settings}
        categories={(data?.categories ?? []).filter((c) => c.kind === 'expense' && !c.archived)}
        onClose={() => setSettings(false)}
        onSave={async (changes) => {
          try {
            await repos.shopping.updateList(list.id, changes);
            setSettings(false);
          } catch (e) {
            warn('Falha ao salvar a lista')(e);
            toast({ message: 'Não foi possível salvar: o nome precisa ter de 1 a 60 caracteres.' });
          }
        }}
        onDelete={() => void removeList()}
      />
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  flex: { flex: 1, minWidth: 0 },
  addRow: { flexDirection: 'row', alignItems: 'flex-end', gap: t.space[3] },
}));
