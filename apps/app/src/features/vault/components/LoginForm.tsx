// Nova senha e Editar senha (protótipo aprovado em 01/01/2027): o cartão ganha forma enquanto se digita, a senha já vem
// sorteada e, ao guardar, o cadeado fecha. O rascunho fica selado: se o cofre trancar no meio, volta ao abrir.
import { samePassword, sameSite, siteName, strength, usedAccounts, type ItemContent } from '@glife/domain/vault';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Info, Plus, ShieldAlert, StickyNote, TriangleAlert } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, View, type TextInputInstance } from 'react-native';

import { Chip, CreateHeader, Icon, Input, Screen, SegmentedControl, Text, WindowSplit, makeStyles, usePane, useTheme, useToast, useWindowSplit, type InputProps } from '@/shared/ui';

import { hasChanges, type FormField, type FormMode } from '../data/vaultForm';
import { useGenerator } from '../hooks/useGenerator';
import { useSecretCopy } from '../hooks/useSecretCopy';
import { useSealedDraft, useVaultForm } from '../hooks/useVaultForm';
import { useVault, type VaultEntry } from '../hooks/VaultProvider';
import { GeneratorPanel } from './GeneratorPanel';
import { SavedOverlay } from './SavedOverlay';
import { SecretInput } from './Secret';
import { StrengthMeter } from './Strength';
import { StarIcon, VaultCard } from './VaultCard';
import { FormRow, Notice, Shake } from './formParts';

const MAX_SITES = 20;
const ACCOUNTS = 3;
const MODES = [
  { value: 'random', label: 'Aleatória' },
  { value: 'phrase', label: 'Frase' },
] as const;
const MODES_NEW = [...MODES, { value: 'own', label: 'Já tenho' }] as const;
const MODES_EDIT = [...MODES, { value: 'own', label: 'A de agora' }] as const;
/** Nada de preenchimento nem correção: o que se digita aqui fica no cofre. */
const PLAIN = { autoCapitalize: 'none', autoCorrect: false, autoComplete: 'off', importantForAutofill: 'no' } as const satisfies InputProps;

export function LoginForm({ entry }: { entry: VaultEntry | null }) {
  const s = useStyles();
  const t = useTheme();
  const toast = useToast();
  const copy = useSecretCopy();
  const pane = usePane();
  const two = useWindowSplit();
  const { entries, draft, setFresh } = useVault();
  const f = useVaultForm(entry, 'login');
  const { start, restored, form, set, problem } = f;

  const [mode, setMode] = useState<FormMode>(restored?.mode ?? (entry ? 'own' : 'random'));
  const generator = useGenerator(mode === 'phrase' ? 'phrase' : 'random', restored && restored.mode !== 'own' ? restored.content.password : undefined);
  // Trocar de modo não perde a senha digitada.
  const [typed, setTyped] = useState(restored?.mode === 'own' ? restored.content.password : start.password);
  const [shown, setShown] = useState(!entry);
  const password = mode === 'own' ? typed : generator.value;
  const content = useMemo<ItemContent>(() => ({ ...form, password }), [form, password]);
  const [saved, setSaved] = useState<{ id: string; content: ItemContent } | null>(null);
  const dirty = !saved && hasChanges(start, content, !entry && mode !== 'own');
  useSealedDraft(f, content, mode, dirty);

  // O nome sai do site até alguém escrever outro.
  const [auto, setAuto] = useState(() => !form.name || form.name === siteName(form.sites[0] ?? ''));
  const [noting, setNoting] = useState(!!form.notes);
  const [openedNote, setOpenedNote] = useState(false);
  const site = form.sites[0] ?? '';
  const setSite = (at: number, text: string) => set({ sites: form.sites.map((x, i) => (i === at ? text : x)), ...(at === 0 && auto ? { name: siteName(text) } : {}) });
  const setName = (name: string) => {
    setAuto(!name);
    set({ name });
  };

  const alive = useMemo(() => entries?.filter((e) => !e.item.deletedAt) ?? [], [entries]);
  const accounts = useMemo(() => (entry ? [] : usedAccounts(alive, ACCOUNTS)), [alive, entry]);
  const twin = entry || saved ? null : sameSite(alive, site, null);
  const repeated = mode === 'own' && !saved ? samePassword(alive, typed, entry?.id ?? null) : null;
  const level = password ? strength(password) : null;

  const siteInput = useRef<TextInputInstance>(null);
  const passwordInput = useRef<TextInputInstance>(null);
  useEffect(() => {
    if (problem?.field === 'site') siteInput.current?.focus();
    if (problem?.field === 'password') passwordInput.current?.focus();
  }, [problem]);
  const wrong = (field: FormField) => (problem?.field === field ? problem.message : undefined);
  const attempt = (field: FormField) => (problem?.field === field ? problem.attempt : 0);

  const choose = (next: FormMode) => {
    setMode(next);
    if (next !== 'own') generator.change({ kind: next });
  };
  const submit = async () => {
    const done = await f.submit(content, mode === 'own' ? undefined : generator.remember);
    if (!done) return;
    if (!entry) return setSaved(done);
    f.leave();
    toast({ message: password !== start.password ? 'Salva. A anterior ficou nas versões' : 'Mudança salva' });
  };
  const finish = () => {
    if (saved) setFresh(saved.id);
    f.leave();
  };
  const openTwin = (id: string) => {
    // Uma senha já digitada continua no rascunho; só o site, não.
    if (!typed) draft.drop(f.draftKey);
    router.replace({ pathname: '/senhas/[id]', params: { id } });
  };

  const favorite = () => set({ favorite: !form.favorite });
  const card = <VaultCard name={form.name || siteName(site)} account={form.username.trim()} letters={password.length} level={level} tall={two} favorite={form.favorite} onFavorite={favorite} />;
  const gap = two ? t.space[3] : t.space[4.5];
  return (
    <WindowSplit
      two={two}
      side={card}
      over={
        saved && (
          <>
            {!pane.flat && <StatusBar style="light" />}
            <SavedOverlay name={saved.content.name} account={saved.content.username} onCopy={() => void copy('Senha copiada', saved.content.password)} onDone={finish} />
          </>
        )
      }
    >
      <Screen header={<CreateHeader title={entry ? 'Editar senha' : 'Nova senha'} onSave={() => void submit()} saving={f.saving} dirty={dirty} fallback="/senhas" onClose={saved ? finish : f.leave} />}>
        <View style={{ gap }}>
          {!two && card}
          <View style={pane.flat ? s.pair : { gap }}>
            <View style={pane.flat && s.half}>
              <Shake attempt={attempt('site')}>
                <Input
                  ref={siteInput}
                  label="Site ou app"
                  value={site}
                  onChangeText={(text) => setSite(0, text)}
                  error={wrong('site')}
                  placeholder="exemplo.com"
                  maxLength={2000}
                  keyboardType="url"
                  // No celular o teclado esconderia o cartão logo de saída.
                  autoFocus={!entry && pane.flat && Platform.OS === 'web'}
                  {...PLAIN}
                />
              </Shake>
            </View>
            <View style={pane.flat && s.half}>
              <Input label="Nome" value={form.name} onChangeText={setName} placeholder="Como você chama" maxLength={200} autoComplete="off" importantForAutofill="no" />
            </View>
          </View>
          {twin?.content && (
            <Notice icon={Info} action="Abrir" onAction={() => openTwin(twin.id)}>
              {`Você já tem ${twin.content.name} no cofre.`}
            </Notice>
          )}
          <View style={s.account}>
            <Input label="Usuário ou e-mail" value={form.username} onChangeText={(username) => set({ username })} placeholder="E-mail, CPF ou apelido" maxLength={500} keyboardType="email-address" {...PLAIN} />
            {accounts.length > 0 && (
              <View style={s.chips} accessibilityLabel="Contas que você já usa">
                {accounts.map((a) => (
                  <Chip key={a} size="sm" label={a} selected={form.username === a} onPress={() => set({ username: a })} />
                ))}
              </View>
            )}
          </View>
          <View style={s.password}>
            <Text variant="overline" tone="secondary">
              Senha
            </Text>
            <SegmentedControl label="Como quer a senha" shape="block" options={entry ? MODES_EDIT : MODES_NEW} value={mode} onChange={choose} />
            <View style={[s.panel, two && s.panelTight]}>
              {mode === 'own' ? (
                <>
                  <Shake attempt={attempt('password')}>
                    <SecretInput
                      inputRef={passwordInput}
                      label="Senha"
                      value={typed}
                      onChangeText={(text) => {
                        setTyped(text);
                        set({});
                      }}
                      error={wrong('password')}
                      placeholder="Cole ou digite"
                      maxLength={2000}
                      shown={shown}
                      onToggle={setShown}
                    />
                  </Shake>
                  <StrengthMeter level={level} />
                  {repeated?.content ? (
                    <Notice icon={TriangleAlert} action="Criar outra" onAction={() => choose('random')}>
                      {`Esta senha já é usada em ${repeated.content.name}.`}
                    </Notice>
                  ) : (
                    level &&
                    level !== 'strong' && (
                      <Notice icon={ShieldAlert} action="Criar outra" onAction={() => choose('random')}>
                        Dá para deixar mais segura.
                      </Notice>
                    )
                  )}
                </>
              ) : (
                <GeneratorPanel generator={generator} />
              )}
            </View>
          </View>
          <View>
            {!two && <FormRow leading={<StarIcon on={form.favorite} />} label="Favorita" checked={form.favorite} divider onPress={favorite} />}
            {form.sites.slice(1).map((x, i) => (
              <View key={i} style={s.extra}>
                <Shake attempt={attempt('sites')}>
                  <Input label={`Site ${i + 2}`} value={x} onChangeText={(text) => setSite(i + 1, text)} error={wrong('sites')} placeholder="exemplo.com" maxLength={2000} keyboardType="url" {...PLAIN} />
                </Shake>
              </View>
            ))}
            {entry && form.sites.every(Boolean) && form.sites.length < MAX_SITES && (
              <FormRow leading={<Icon icon={Plus} color="textTertiary" />} label="Outro site" divider onPress={() => set({ sites: [...form.sites, ''] })} />
            )}
            <FormRow
              leading={<Icon icon={StickyNote} color="textTertiary" />}
              label="Anotação"
              expanded={noting}
              onPress={() => {
                setNoting((on) => !on);
                setOpenedNote(true);
              }}
            />
            {noting && (
              <Input
                value={form.notes}
                onChangeText={(notes) => set({ notes })}
                accessibilityLabel="Anotação"
                placeholder="O que ajuda a lembrar desta conta"
                maxLength={10_000}
                multiline
                autoFocus={openedNote}
                style={s.area}
                importantForAutofill="no"
              />
            )}
          </View>
        </View>
      </Screen>
    </WindowSplit>
  );
}

const useStyles = makeStyles((t) => ({
  pair: { flexDirection: 'row', gap: t.space[3] },
  half: { flex: 1, minWidth: t.space[0] },
  account: { gap: t.space[2.5] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
  password: { gap: t.space[2.5] },
  // Altura de sempre: trocar de modo não move o que vem embaixo.
  panel: { minHeight: t.size.generator, gap: t.space[3.5] },
  panelTight: { gap: t.space[2], minHeight: t.size.generatorTight },
  extra: { paddingVertical: t.space[1.5] },
  area: { minHeight: t.size.textAreaMinHeight },
}));
