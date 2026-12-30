// Ajustes de Finanças → Open Finance (protótipo v2, `is.openFinance`; fluxo de conexão do protótipo of-config): conectar um banco do MeuPluggy
// (colar o código da conexão, buscar as contas, ligar cada uma a uma conta do Glife, escolher a data inicial), ver o
// estado, buscar de novo, desconectar e escolher o que o Glife faz sozinho.
import { addDays, type IsoDate } from '@glife/domain/finance';
import { PERSONAL_CONNECTIONS_MAX, type BankConnection, type PluggyAccountInfo } from '@glife/domain/openfinance';
import * as Clipboard from 'expo-clipboard';
import { ClipboardPaste, Landmark, List, Plus, RefreshCw, Search, Unplug } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { BackHeader, Button, Card, Chip, Dialog, Input, ListGroup, ListItem, OverflowMenu, Reveal, Screen, Section, SectionHeader, Switch, Text, makeStyles, useToast, type OverflowMenuItem, Block, Columns, useFrame } from '@/shared/ui';

import { accountIcon } from '../components/categories';
import { dm, todayIso } from '../components/format';
import { ActionSheetList, FinanceRow, InfoNote, type SheetAction } from '../components/kit';
import { DateRow } from '../components/ui';
import { useFinance } from '../hooks/FinanceData';
import { useOpenFinance } from '../hooks/OpenFinanceData';
import { lastSyncLabel } from './BankReviewScreen';

const RENEW_WARN_DAYS = 15;
const KIND_LABEL = { checking: 'Conta corrente', savings: 'Poupança', credit_card: 'Cartão de crédito' } as const;

type Step = { kind: 'idle' } | { kind: 'found'; accounts: PluggyAccountInfo[] };

export function OpenFinanceSettingsScreen() {
  const { wide } = useFrame();
  const s = useStyles();
  const toast = useToast();
  const today = todayIso();
  const of = useOpenFinance();
  const { data } = useFinance();
  const [adding, setAdding] = useState(false);
  const [itemId, setItemId] = useState('');
  const [bankName, setBankName] = useState('');
  const [step, setStep] = useState<Step>({ kind: 'idle' });
  const [links, setLinks] = useState<Record<string, string | null>>({});
  const [from, setFrom] = useState<'today' | 'month' | 'other'>('today');
  const [otherDate, setOtherDate] = useState<IsoDate>(addDays(today, -7));
  const [busy, setBusy] = useState<'find' | 'connect' | 'pull' | 'disconnect' | null>(null);
  const [leaving, setLeaving] = useState<BankConnection | null>(null);
  const [bankFor, setBankFor] = useState<BankConnection | null>(null);
  if (!of || !data) return <Screen>{null}</Screen>;

  const live = of.connections.filter((c) => c.status !== 'disconnected');
  const accounts = data.accounts.filter((a) => !a.archived);
  const showConnect = adding || live.length === 0;
  const importFrom: IsoDate = from === 'today' ? today : from === 'month' ? (`${today.slice(0, 8)}01` as IsoDate) : otherDate;

  const find = async () => {
    if (!of.client || !itemId.trim()) return;
    setBusy('find');
    try {
      const found = await of.client.accounts(itemId.trim());
      if (found.length === 0) {
        toast({ message: 'Não encontrei contas nesse código. Confira no painel da Pluggy.' });
        return;
      }
      // Sugestão: o primeiro cartão do Glife para o cartão do banco, a primeira conta para a conta.
      setLinks(
        Object.fromEntries(
          found.map((f) => [f.provider_account_id, accounts.find((a) => (f.kind === 'credit_card') === (a.kind === 'credit_card'))?.id ?? null]),
        ),
      );
      setStep({ kind: 'found', accounts: found });
      if (!bankName.trim()) setBankName('Nubank');
    } catch (e) {
      toast({ message: e instanceof Error ? e.message : 'Não deu para buscar agora.' });
    } finally {
      setBusy(null);
    }
  };

  const connect = async () => {
    if (!of.client || step.kind !== 'found') return;
    setBusy('connect');
    try {
      const res = await of.client.connect({
        itemId: itemId.trim(),
        bankName: bankName.trim() || 'Banco',
        importFrom,
        links: step.accounts.map((a) => ({
          providerAccountId: a.provider_account_id,
          kind: a.kind,
          name: a.name,
          numberHint: a.number_hint,
          accountId: links[a.provider_account_id] ?? null,
        })),
      });
      toast({ message: `${bankName.trim() || 'Banco'} conectado${res.imported ? ` · ${res.imported} para revisar` : ''}` });
      setAdding(false);
      setStep({ kind: 'idle' });
      setItemId('');
    } catch (e) {
      toast({ message: e instanceof Error ? e.message : 'Não deu para conectar agora.' });
    } finally {
      setBusy(null);
    }
  };

  const pull = async (c: BankConnection) => {
    if (!of.client) return;
    setBusy('pull');
    try {
      const res = await of.client.pull(c.id);
      toast({ message: res.imported ? `${res.imported} novas para revisar` : 'Nada novo do banco por enquanto' });
    } catch (e) {
      toast({ message: e instanceof Error ? e.message : 'Não deu para buscar agora.' });
    } finally {
      setBusy(null);
    }
  };

  const disconnect = async () => {
    const c = leaving;
    if (!c || busy) return;
    setBusy('disconnect');
    try {
      await of.repo.disconnect(c.id);
      setLeaving(null);
      toast({ message: `Integração com ${c.bank_name} removida` });
    } catch {
      toast({ message: 'Não foi possível desconectar agora.' });
    } finally {
      setBusy(null);
    }
  };

  const renewSoon = live.find((c) => c.consent_expires_at && daysUntil(c.consent_expires_at) <= RENEW_WARN_DAYS);
  const problem = live.find((c) => c.status === 'error' || c.status === 'expired');

  const pullAll = async () => {
    for (const c of live) await pull(c);
  };
  const menu: OverflowMenuItem[] = [{ label: 'Buscar agora', icon: RefreshCw, onPress: () => void pullAll() }];
  const bankActions = (c: BankConnection): SheetAction[] => [
    { label: 'Buscar agora', icon: RefreshCw, onPress: () => (setBankFor(null), void pull(c)) },
    {
      label: 'Contas usadas',
      icon: List,
      onPress: () => {
        setBankFor(null);
        toast({ message: linksText(c) || 'Nenhuma conta ligada' });
      },
    },
    { label: 'Remover integração', icon: Unplug, destructive: true, onPress: () => (setBankFor(null), setLeaving(c)) },
  ];
  const linksText = (c: BankConnection) =>
    of.links
      .filter((l) => l.connection_id === c.id)
      .map((l) => `${KIND_LABEL[l.kind]} → ${accounts.find((a) => a.id === l.account_id)?.name ?? 'não ligada'}`)
      .join(' · ');
  const kindsText = (c: BankConnection) => {
    const kinds = new Set(of.links.filter((l) => l.connection_id === c.id && l.account_id).map((l) => (l.kind === 'credit_card' ? 'cartão' : 'conta')));
    return kinds.size === 2 ? 'Conta e cartão' : kinds.has('cartão') ? 'Cartão' : kinds.has('conta') ? 'Conta' : 'Sem contas ligadas';
  };
  const bad = (c: BankConnection) => c.status === 'error' || c.status === 'expired';

  return (
    <Screen
      header={<BackHeader title="Open Finance" subtitle="Ajustes de Finanças" fallback="/financas" right={live.length > 0 ? <OverflowMenu label="Mais opções do Open Finance" items={menu} /> : undefined} />}
    >
      <Columns variant="equal"
 side={<Reveal>
<Block>
          <SectionHeader title="O que o Glife faz sozinho" />
          <ListGroup>
            <ListItem
              title="Avisar movimentações novas"
              subtitle="Confere algumas vezes ao dia"
              trailing={<Switch label="Avisar movimentações novas" value={of.prefs.notify} onChange={(v) => of.setPrefs({ ...of.prefs, notify: v })} />}
            />
            <ListItem
              title="Marcar previstos como pagos"
              subtitle="Só com valor exato e um único previsto compatível"
              trailing={<Switch label="Marcar previstos como pagos" value={of.prefs.autoPay} onChange={(v) => of.setPrefs({ ...of.prefs, autoPay: v })} />}
            />
            <ListItem
              title="Lembrar categoria por estabelecimento"
              subtitle="Aprende com o que você corrige"
              separator={false}
              trailing={<Switch label="Lembrar categoria por estabelecimento" value={of.prefs.learn} onChange={(v) => of.setPrefs({ ...of.prefs, learn: v })} />}
            />
          </ListGroup>
        </Block>
        <InfoNote>A conexão é só de leitura: o Glife não move dinheiro. A chave da integração fica só no servidor.</InfoNote>
        {live.length === 1 && (
          <Button
            label="Remover integração"
            accessibilityLabel={`Remover integração com ${live[0]!.bank_name}`}
            variant={wide ? 'danger' : 'ghostDanger'}
            fullWidth={!wide}
            selfAlign={wide ? 'start' : undefined}
            disabled={busy !== null}
            onPress={() => setLeaving(live[0]!)}
          />
        )}
      </Reveal>}
>
<Reveal>

        {problem && (
          <Card>
            <Text variant="emphasis" tone="warning">{problem.bank_name} pede atenção</Text>
            <Text variant="small" tone="secondary">{problem.status_detail ?? 'Abra o Meu Pluggy e confira a conexão.'}</Text>
          </Card>
        )}
        {renewSoon && !problem && (
          <Card>
            <Text variant="emphasis" tone="warning">A autorização do {renewSoon.bank_name} vence em {Math.max(0, daysUntil(renewSoon.consent_expires_at!))} dias</Text>
            <Text variant="small" tone="secondary">Renove no Meu Pluggy para continuar recebendo as compras. Leva um minuto.</Text>
          </Card>
        )}

        {live.length > 0 && (
          <Block>
            <SectionHeader title="Bancos" meta={`${live.length} de ${PERSONAL_CONNECTIONS_MAX} conexões`} />
            <ListGroup still>
              {live.map((c) => (
                <FinanceRow
                  key={c.id}
                  icon={Landmark}
                  title={c.bank_name}
                  tag={bad(c) ? { label: 'Com problema', tone: 'danger' } : { label: 'Ligado', tone: 'success' }}
                  meta={bad(c) ? (c.status_detail ?? 'Pede nova autorização') : `${kindsText(c)} · ${lastSyncLabel([c.last_sync_at])}`}
                  onMore={() => setBankFor(c)}
                  moreLabel={`Opções de ${c.bank_name}`}
                />
              ))}
            </ListGroup>
            {!adding && live.length < PERSONAL_CONNECTIONS_MAX && (
              <Button label="Adicionar outro banco" icon={Plus} variant="secondary" fullWidth onPress={() => setAdding(true)} />
            )}
          </Block>
        )}

        {showConnect && (
          <Section title={live.length ? 'Novo banco' : 'Traga suas compras do banco'}>
            <Card>
              <Text variant="small" tone="secondary">
                1. Conecte o banco no Meu Pluggy. 2. Copie o código da conexão no painel da Pluggy (Demo → Connected Items). 3. Ligue cada conta do banco a uma conta do Glife.
              </Text>
              <Input label="Nome do banco" value={bankName} onChangeText={setBankName} placeholder="Ex.: Nubank" maxLength={60} />
              <Input
                label="Código da conexão (itemId)"
                value={itemId}
                onChangeText={(v) => {
                  setItemId(v);
                  setStep({ kind: 'idle' });
                }}
                autoCapitalize="none"
                autoCorrect={false}
                maxLength={120}
                hint="Sozinho ele não dá acesso a nada: a chave da Pluggy fica só no servidor do Glife."
              />
              <View style={s.row}>
                <Button
                  label="Colar"
                  icon={ClipboardPaste}
                  size="sm"
                  variant="secondary"
                  onPress={() => void Clipboard.getStringAsync().then((v) => v && setItemId(v.trim()))}
                />
                <Button label="Buscar contas" icon={Search} size="sm" loading={busy === 'find'} disabled={!itemId.trim() || !of.client} onPress={() => void find()} />
              </View>
            </Card>

            {step.kind === 'found' && (
              <Card>
                <Text variant="label" tone="tertiary">
                  Ligue cada conta do banco
                </Text>
                {step.accounts.map((a) => {
                  const options = accounts.filter((g) => (a.kind === 'credit_card') === (g.kind === 'credit_card'));
                  return (
                    <View key={a.provider_account_id} style={s.linkBlock}>
                      <Text variant="item">
                        {KIND_LABEL[a.kind]} · {a.name}
                      </Text>
                      {a.number_hint && (
                        <Text variant="mono" tone="tertiary">
                          final {a.number_hint}
                        </Text>
                      )}
                      <View style={s.chips}>
                        {options.map((g) => (
                          <Chip
                            key={g.id}
                            size="sm"
                            label={g.name}
                            icon={accountIcon(g.kind)}
                            selected={links[a.provider_account_id] === g.id}
                            onPress={() => setLinks((prev) => ({ ...prev, [a.provider_account_id]: g.id }))}
                          />
                        ))}
                        <Chip size="sm" label="Não ligar" selected={!links[a.provider_account_id]} onPress={() => setLinks((prev) => ({ ...prev, [a.provider_account_id]: null }))} />
                      </View>
                      {options.length === 0 && (
                        <Text variant="caption" tone="tertiary">
                          Crie {a.kind === 'credit_card' ? 'o cartão' : 'a conta'} em Finanças → Contas para ligar.
                        </Text>
                      )}
                    </View>
                  );
                })}
                <Text variant="label" tone="tertiary">
                  Importar a partir de
                </Text>
                <View style={s.chips}>
                  <Chip size="sm" label="Hoje" selected={from === 'today'} onPress={() => setFrom('today')} />
                  <Chip size="sm" label={`1º de ${dm(`${today.slice(0, 8)}01` as IsoDate).slice(3)}`} selected={from === 'month'} onPress={() => setFrom('month')} />
                  <Chip size="sm" label="Outra" selected={from === 'other'} onPress={() => setFrom('other')} />
                </View>
                {from === 'other' && <DateRow label="Data inicial" date={otherDate} onChange={setOtherDate} />}
                <Text variant="caption" tone="tertiary">
                  Começar de hoje evita uma fila enorme de compras antigas.
                </Text>
                <Button
                  label={`Conectar ${bankName.trim() || 'banco'}`}
                  fullWidth
                  haptic
                  loading={busy === 'connect'}
                  disabled={!Object.values(links).some(Boolean)}
                  onPress={() => void connect()}
                />
              </Card>
            )}
          </Section>
        )}

        </Reveal>
</Columns>

      <ActionSheetList
        visible={!!bankFor}
        title={bankFor?.bank_name ?? ''}
        subtitle={bankFor ? `${bad(bankFor) ? 'Com problema' : 'Ligado'} · ${kindsText(bankFor).toLowerCase()}` : undefined}
        actions={bankFor ? bankActions(bankFor) : []}
        onClose={() => setBankFor(null)}
      />
      <Dialog
        visible={!!leaving}
        onClose={() => { if (busy !== 'disconnect') setLeaving(null); }}
        title={`Remover integração com ${leaving?.bank_name ?? 'banco'}?`}
        message="Paro de receber as movimentações. Os lançamentos que você já fez ficam como estão. Para cancelar de vez a autorização no banco, faça também no Meu Pluggy."
        actions={
          <View style={s.row}>
            <View style={s.flex}>
              <Button label="Cancelar" variant="neutral" fullWidth disabled={busy === 'disconnect'} onPress={() => setLeaving(null)} />
            </View>
            <View style={s.flex}>
              <Button label="Remover" variant="inverse" fullWidth loading={busy === 'disconnect'} disabled={busy !== null} onPress={() => void disconnect()} />
            </View>
          </View>
        }
      />
    </Screen>
  );
}

const daysUntil = (iso: string) => Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000);

const useStyles = makeStyles((t) => ({
  flex: { flex: 1 },
  row: { flexDirection: 'row', gap: t.space[2], flexWrap: 'wrap', alignItems: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
  linkBlock: { gap: t.space[1.5], paddingVertical: t.space[2] },
}));
