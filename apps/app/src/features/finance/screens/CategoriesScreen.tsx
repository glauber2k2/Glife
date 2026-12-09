// Categorias (protótipo v2, `is.categorias`): Gastos e Receitas em abas, cada uma com cor, ícone e o orçamento do mês.
// A ordem aqui é a ordem dos chips no Novo lançamento ("Ordenar": subir/descer). Arquivada some das escolhas, mas
// os lançamentos antigos continuam com ela ("Reativar").
import { budgetFor, monthOf, type Category, type CategoryKind } from '@glife/domain/finance';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowUpDown, Check, Plus } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { BackHeader, Button, EmptyState, ListGroup, OverflowMenu, Reveal, Screen, SectionHeader, SegmentedControl, makeStyles, useToast, type OverflowMenuItem } from '@/shared/ui';

import { categoryHue, categoryIcon } from '../components/categories';
import { categoryMeta } from '../components/categoryForm';
import { failureReason } from '../components/errors';
import { todayIso } from '../components/format';
import { FinanceRow, InfoNote } from '../components/kit';
import { OrderArrows } from '../components/ui';
import { useMoneyFormat } from '../hooks/useMoneyFormat';
import { useFinance } from '../hooks/FinanceData';
import { useFinanceActions } from '../hooks/useFinanceActions';
import { useOrdering } from '../hooks/useOrdering';

const TABS = [
  { value: 'expense', label: 'Gastos' },
  { value: 'income', label: 'Receitas' },
] as const;

export function CategoriesScreen() {
  const { money } = useMoneyFormat();
  const s = useStyles();
  const toast = useToast();
  const params = useLocalSearchParams<{ tipo?: string }>();
  const month = monthOf(todayIso());
  const { data } = useFinance();
  const { reorderCategories, unarchiveCategory } = useFinanceActions();
  const [kind, setKind] = useState<CategoryKind>(params.tipo === 'income' ? 'income' : 'expense');
  const [ordering, setOrdering] = useState(false);
  const ofKind = useMemo(() => (data?.categories ?? []).filter((c) => c.deleted_at === null && c.kind === kind), [data, kind]);
  const kindIds = useMemo(() => ofKind.map((c) => c.id), [ofKind]);
  const order = useOrdering(kindIds, reorderCategories, (e) => {
    console.warn('Falha ao reordenar as categorias', e);
    toast({ message: `Não foi possível salvar a ordem: ${failureReason(e)}` });
  });
  const uses = useMemo(() => {
    const n = new Map<string, number>();
    for (const tx of data?.transactions ?? []) {
      if (tx.deleted_at === null && tx.category_id) n.set(tx.category_id, (n.get(tx.category_id) ?? 0) + 1);
    }
    return n;
  }, [data]);

  if (!data) return <Screen>{null}</Screen>;

  const active = order.sort(ofKind.filter((c) => !c.archived));
  const archived = ofKind.filter((c) => c.archived);
  const kindWord = kind === 'income' ? 'receita' : 'gasto';

  const changeKind = (next: CategoryKind) => {
    order.reset();
    setOrdering(false);
    setKind(next);
  };
  const toggleOrdering = () => {
    if (ordering) order.reset();
    setOrdering(!ordering);
  };
  const create = () => router.push({ pathname: '/financas/categoria/[id]', params: { id: 'novo', tipo: kind } });
  const edit = (c: Category) => router.push({ pathname: '/financas/categoria/[id]', params: { id: c.id } });

  const reactivate = async (c: Category) => {
    try {
      await unarchiveCategory(c.id);
      toast({ message: 'Categoria de volta às escolhas' });
    } catch (e) {
      console.warn('Falha ao reativar a categoria', e);
      toast({ message: `Não foi possível reativar: ${failureReason(e)}` });
    }
  };

  const menu: OverflowMenuItem[] =
    active.length > 1 ? [{ label: ordering ? 'Terminar de ordenar' : 'Ordenar categorias', icon: ordering ? Check : ArrowUpDown, onPress: toggleOrdering }] : [];

  return (
    <Screen
      header={
        <BackHeader
          title="Categorias"
          subtitle="Finanças"
          fallback="/financas"
          right={menu.length ? <OverflowMenu label="Mais opções de Categorias" items={menu} /> : undefined}
        />
      }
      toolbar={<SegmentedControl label="Tipo de categoria" options={TABS} value={kind} onChange={changeKind} />}
      footer={<Button label="Nova categoria" icon={Plus} haptic fullWidth onPress={create} />}
    >
      <Reveal key={kind}>
        {active.length === 0 ? (
          <EmptyState title={`Nenhuma categoria de ${kindWord}`} message="Crie uma para usar nos lançamentos." mood="feliz" />
        ) : (
          <ListGroup>
            {active.map((c, i) => (
              <FinanceRow
                key={c.id}
                icon={categoryIcon(c.icon)}
                hue={categoryHue(c.color)}
                title={c.name}
                meta={categoryMeta(c.kind, budgetFor(c.id, month, data.budgets), money)}
                chevron={!ordering}
                trailing={ordering ? <OrderArrows name={c.name} first={i === 0} last={i === active.length - 1} onMove={(d) => order.move(active, c.id, d)} /> : undefined}
                onPress={ordering ? undefined : () => edit(c)}
              />
            ))}
          </ListGroup>
        )}

        {archived.length > 0 && (
          <View style={s.block}>
            <SectionHeader title="Arquivadas" />
            <ListGroup>
              {archived.map((c) => {
                const n = uses.get(c.id) ?? 0;
                return (
                  <FinanceRow
                    key={c.id}
                    icon={categoryIcon(c.icon)}
                    hue={categoryHue(c.color)}
                    title={c.name}
                    meta={`Arquivada · ${n ? `${n} ${n === 1 ? 'lançamento' : 'lançamentos'}` : 'sem lançamentos'}`}
                    action={{ label: 'Reativar', onPress: () => void reactivate(c) }}
                    onPress={() => edit(c)}
                  />
                );
              })}
            </ListGroup>
          </View>
        )}
        <InfoNote>Arquivar tira a categoria das escolhas, mas os lançamentos antigos continuam com ela.</InfoNote>
      </Reveal>
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  block: { gap: t.space[3] },
}));
