// Nota segura: nome, um código opcional e o texto.
import { WandSparkles } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { View, type TextInputInstance } from 'react-native';

import { Button, CreateHeader, Input, Screen, makeStyles, useToast } from '@/shared/ui';

import { hasChanges } from '../data/vaultForm';
import { useSealedDraft, useVaultForm } from '../hooks/useVaultForm';
import { useVault, type VaultEntry } from '../hooks/VaultProvider';
import { GeneratorSheet } from './GeneratorSheet';
import { SecretInput } from './Secret';
import { Shake } from './formParts';

export function NoteForm({ entry }: { entry: VaultEntry | null }) {
  const s = useStyles();
  const toast = useToast();
  const { setFresh } = useVault();
  const f = useVaultForm(entry, 'note');
  const { form, set, problem } = f;
  const [shown, setShown] = useState(!entry);
  const [generating, setGenerating] = useState(false);
  const dirty = hasChanges(f.start, form, false);
  useSealedDraft(f, form, 'own', dirty);
  const name = useRef<TextInputInstance>(null);
  useEffect(() => {
    if (problem) name.current?.focus();
  }, [problem]);

  const submit = async () => {
    const saved = await f.submit(form);
    if (!saved) return;
    if (!entry) setFresh(saved.id);
    f.leave();
    toast({ message: !entry ? 'Nota no cofre' : form.password !== f.start.password ? 'Salva. A anterior ficou nas versões' : 'Mudança salva' });
  };
  return (
    <Screen header={<CreateHeader title={entry ? 'Editar nota' : 'Nova nota segura'} onSave={() => void submit()} saving={f.saving} dirty={dirty} fallback="/senhas" onClose={f.leave} />}>
      <View style={s.fields}>
        <Shake attempt={problem?.attempt ?? 0}>
          <Input ref={name} label="Nome" value={form.name} onChangeText={(text) => set({ name: text })} error={problem?.message} placeholder="Ex.: Wi-Fi de casa" maxLength={200} autoComplete="off" importantForAutofill="no" />
        </Shake>
        <SecretInput label="Código ou senha (opcional)" value={form.password} onChangeText={(password) => set({ password })} maxLength={2000} shown={shown} onToggle={setShown} />
        <Button label="Gerar senha forte" variant="secondary" size="sm" icon={WandSparkles} onPress={() => setGenerating(true)} />
        <Input label="Nota" value={form.notes} onChangeText={(notes) => set({ notes })} maxLength={10_000} multiline style={s.area} importantForAutofill="no" />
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
