// Compras (protótipo v2, `is.compras`): as listas com a categoria do gasto, quantos itens faltam e o total estimado.
// "Nova lista" abre a folha do nome; criar leva direto para a lista.
import { SHOPPING_LIST_NAME_MAX, listSummary } from '@glife/domain/finance';
import { router } from 'expo-router';
import { Plus, ShoppingBasket } from 'lucide-react-native';
import { useState } from 'react';

import { useOpenItem, useSplit, useSplitItems } from '@/shared/navigation/Split';
import { BackHeader, Button, EmptyState, Input, ListGroup, Reveal, Screen, Sheet, Text, useToast } from '@/shared/ui';

import { categoryHue, categoryIcon } from '../components/categories';
import { FinanceRow, InfoNote } from '../components/kit';
import { useFinance } from '../hooks/FinanceData';
import { useMoneyFormat } from '../hooks/useMoneyFormat';
import { suggestCategory, useShopping } from '../hooks/useShopping';

export function ShoppingListsScreen() {
  const split = useSplit('list');
  const openList = useOpenItem('list', (id) => router.push({ pathname: '/financas/compra/[id]', params: { id } }));
  const { money } = useMoneyFormat();
  const toast = useToast();
  const { repos, data } = useFinance();
  const snap = useShopping();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);

  const categories = new Map((data?.categories ?? []).map((c) => [c.id, c]));
  const create = async () => {
    const n = name.trim();
    if (!n) {
      toast({ message: 'Dê um nome para a lista' });
      return;
    }
    setBusy(true);
    try {
      const list = await repos.shopping.createList({ name: n, category_id: suggestCategory(n, data?.categories ?? []) });
      setCreating(false);
      setName('');
      router.push({ pathname: '/financas/compra/[id]', params: { id: list.id } });
    } catch (e) {
      console.warn('Falha ao criar a lista', e);
      toast({ message: 'Não foi possível criar a lista: o nome precisa ter de 1 a 60 caracteres, numa linha só.' });
    } finally {
      setBusy(false);
    }
  };
  const startNew = () => {
    setName('');
    setCreating(true);
  };

  useSplitItems(snap?.lists.map((l) => l.id) ?? []);
  return (
    <Screen
      header={<BackHeader title="Compras" subtitle="Finanças" fallback="/financas" />}
      footer={<Button label="Nova lista" icon={Plus} haptic fullWidth onPress={startNew} />}
    >
      {snap && (
        <Reveal>
          {snap.lists.length === 0 ? (
            <EmptyState title="Nenhuma lista ainda" message="Monte a lista do mercado, da farmácia ou da casa." mood="feliz" />
          ) : (
            <ListGroup>
              {snap.lists.map((l) => {
                const items = snap.items.filter((i) => i.list_id === l.id);
                const sum = listSummary(items);
                const cat = l.category_id ? categories.get(l.category_id) : undefined;
                const status =
                  sum.count === 0
                    ? 'Vazia'
                    : `${sum.count} ${sum.count === 1 ? 'item' : 'itens'} · ${sum.pending === 0 ? 'tudo no carrinho' : sum.pending === 1 ? 'falta 1' : `faltam ${sum.pending}`}`;
                return (
                  <FinanceRow
                    key={l.id}
                    icon={cat ? categoryIcon(cat.icon) : ShoppingBasket}
                    hue={cat ? categoryHue(cat.color) : undefined}
                    title={l.name}
                    meta={status}
                    value={sum.priced ? `${sum.approx ? '≈ ' : ''}${money(sum.totalCents)}` : undefined}
                    chevron
                    selected={split?.selected === l.id}
                    onPress={() => openList(l.id)}
                  />
                );
              })}
            </ListGroup>
          )}
          <InfoNote>Ao comprar, a lista vira um gasto com um toque: valor, conta e categoria já vêm preenchidos.</InfoNote>
        </Reveal>
      )}

      <Sheet visible={creating} onClose={() => setCreating(false)} title="Nova lista">
        <Input
          label="Nome da lista"
          value={name}
          onChangeText={setName}
          autoFocus
          placeholder="Ex.: Mercado"
          maxLength={SHOPPING_LIST_NAME_MAX}
          returnKeyType="done"
          onSubmitEditing={() => void create()}
        />
        <Text variant="small" tone="tertiary">
          Com o nome de uma categoria, o gasto já vai para ela.
        </Text>
        <Button label="Criar lista" fullWidth haptic loading={busy} disabled={!name.trim()} onPress={() => void create()} />
      </Sheet>
    </Screen>
  );
}
