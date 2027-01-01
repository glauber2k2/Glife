// Nova senha, nova nota segura e edição. O rascunho fica selado: se o cofre trancar no meio, volta ao abrir.
import { blankContent, cleanSite, type ItemContent } from '@glife/domain/vault';
import { useLocalSearchParams } from 'expo-router';
import { Plus, WandSparkles } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { UserFacingError, errorText } from '@/shared/lib/errorText';
import { goBackOr } from '@/shared/navigation/backNavigation';
import { BackHeader, Button, CreateHeader, EmptyState, Input, Screen, makeStyles, useToast } from '@/shared/ui';

import { GeneratorSheet } from '../components/GeneratorSheet';
import { SecretInput } from '../components/Secret';
import { useVault, type VaultEntry } from '../hooks/VaultProvider';

const MAX_SITES = 20;

/** O que vai ser gravado a partir do que foi digitado. Recusa com o motivo. */
export function readForm(form: ItemContent): ItemContent {
  const typed = form.sites.map((s) => s.trim()).filter(Boolean);
  const sites = [...new Set(typed.map((s) => cleanSite(s)))];
  if (sites.some((s) => s === null)) throw new UserFacingError('Confira o site: só o endereço, como exemplo.com.');
  const clean = { ...form, username: form.username.trim(), sites: sites as string[], notes: form.notes.trimEnd() };
  const name = form.name.trim() || clean.sites[0] || '';
  if (!name) throw new UserFacingError('Dê um nome para achar depois.');
  return { ...clean, name };
}

export function VaultFormScreen() {
  const { id, tipo } = useLocalSearchParams<{ id?: string; tipo?: string }>();
  const { entries } = useVault();
  const entry = id ? entries?.find((e) => e.id === id) : null;
  if (id && !entry?.content)
    return (
      <Screen header={<BackHeader fallback="/senhas" />}>
        {entries && <EmptyState title="Não dá para editar" message="Este item não está no cofre ou não pôde ser aberto." mood="pensando" />}
      </Screen>
    );
  return <Form key={id ?? 'nova'} entry={entry ?? null} kind={tipo === 'nota' ? 'note' : 'login'} />;
}

function Form({ entry, kind }: { entry: VaultEntry | null; kind: ItemContent['kind'] }) {
  const s = useStyles();
  const toast = useToast();
  const { save, draft, touch } = useVault();
  const draftKey = entry?.id ?? `nova-${kind}`;
  const [start] = useState<ItemContent>(() => entry?.content ?? blankContent(kind, new Date().toISOString()));
  const [form, setForm] = useState<ItemContent>(() => {
    const first = draft.take(draftKey) ?? start;
    return first.sites.length ? first : { ...first, sites: [''] };
  });
  const [shown, setShown] = useState(!entry);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const note = form.kind === 'note';
  const plain = (c: ItemContent) => JSON.stringify({ ...c, sites: c.sites.filter(Boolean) });
  const dirty = plain(form) !== plain(start);

  useEffect(() => {
    touch();
    if (dirty) draft.keep(draftKey, { ...form, sites: form.sites.map((x) => x.slice(0, 253)) });
    else draft.drop(draftKey);
  }, [form, dirty, draft, draftKey, touch]);

  const set = (patch: Partial<ItemContent>) => setForm((f) => ({ ...f, ...patch }));
  const setSite = (at: number, text: string) => setForm((f) => ({ ...f, sites: f.sites.map((x, i) => (i === at ? text : x)) }));
  const leave = () => {
    draft.drop(draftKey);
    goBackOr('/senhas');
  };
  const submit = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await save(entry?.id ?? null, readForm(form));
      draft.drop(draftKey);
      goBackOr('/senhas');
      toast({ message: !entry ? (note ? 'Nota no cofre' : 'Senha no cofre') : form.password !== start.password ? 'Salva. A anterior ficou nas versões' : 'Mudança salva' });
    } catch (e) {
      toast({ message: errorText(e) });
    } finally {
      setSaving(false);
    }
  };

  const title = entry ? (note ? 'Editar nota' : 'Editar senha') : note ? 'Nova nota segura' : 'Nova senha';
  return (
    <Screen header={<CreateHeader title={title} onSave={() => void submit()} saving={saving} dirty={dirty} fallback="/senhas" onClose={leave} />}>
      <View style={s.fields}>
        <Input label="Nome" value={form.name} onChangeText={(name) => set({ name })} placeholder={note ? 'Ex.: Wi-Fi de casa' : 'Ex.: Banco Aurora'} maxLength={200} autoComplete="off" importantForAutofill="no" />
        {!note && (
          <Input
            label="Usuário ou e-mail"
            value={form.username}
            onChangeText={(username) => set({ username })}
            maxLength={500}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            autoComplete="off"
            importantForAutofill="no"
          />
        )}
        <SecretInput label={note ? 'Código ou senha (opcional)' : 'Senha'} value={form.password} onChangeText={(password) => set({ password })} maxLength={2000} shown={shown} onToggle={setShown} />
        <Button label="Gerar senha forte" variant="secondary" size="sm" icon={WandSparkles} onPress={() => setGenerating(true)} />
        {!note &&
          form.sites.map((site, i) => (
            <Input
              key={i}
              label={i === 0 ? 'Site' : `Site ${i + 1}`}
              value={site}
              onChangeText={(text) => setSite(i, text)}
              placeholder="exemplo.com"
              maxLength={2000}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              autoComplete="off"
              importantForAutofill="no"
            />
          ))}
        {!note && form.sites.every(Boolean) && form.sites.length < MAX_SITES && <Button label="Outro site" variant="ghost" size="sm" icon={Plus} onPress={() => set({ sites: [...form.sites, ''] })} />}
        <Input label={note ? 'Nota' : 'Anotação'} value={form.notes} onChangeText={(notes) => set({ notes })} maxLength={10_000} multiline style={s.area} importantForAutofill="no" />
      </View>
      <GeneratorSheet
        visible={generating}
        onClose={() => setGenerating(false)}
        onUse={(password) => {
          set({ password });
          setShown(true);
        }}
      />
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  fields: { gap: t.space[3.5] },
  area: { minHeight: t.size.textAreaMinHeight },
}));
