// Folha do gerador. O que for usado fica guardado, cifrado, por 30 dias neste aparelho.
import type { SealedItem } from '@glife/domain/vault';
import { Copy, History } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, IconButton, ListGroup, SegmentedControl, Sheet, Text, makeStyles } from '@/shared/ui';

import { capital, whenText } from '../data/vaultText';
import { useGenerator } from '../hooks/useGenerator';
import { useSecretCopy } from '../hooks/useSecretCopy';
import { useVault } from '../hooks/VaultProvider';
import { GeneratorPanel } from './GeneratorPanel';
import { SecretText } from './Secret';

const KINDS = [
  { value: 'random', label: 'Aleatória' },
  { value: 'phrase', label: 'Frase' },
] as const;

interface GeneratorSheetProps {
  visible: boolean;
  onClose: () => void;
  /** com ela, "Usar esta" leva a senha para o campo; sem ela, o botão copia */
  onUse?: (password: string) => void;
}

export function GeneratorSheet(props: GeneratorSheetProps) {
  return (
    <Sheet visible={props.visible} onClose={props.onClose} title="Gerar senha">
      {props.visible && <Generator {...props} />}
    </Sheet>
  );
}

function Generator({ onClose, onUse }: GeneratorSheetProps) {
  const s = useStyles();
  const copy = useSecretCopy();
  const { generated } = useVault();
  const generator = useGenerator();
  const [past, setPast] = useState<SealedItem[] | null>(null);

  const use = async () => {
    await generator.remember();
    onClose();
    if (onUse) onUse(generator.value);
    else void copy('Senha copiada', generator.value);
  };

  if (past) return <Past items={past} onBack={() => setPast(null)} />;
  return (
    <>
      <SegmentedControl label="Tipo" shape="block" options={KINDS} value={generator.kind} onChange={(kind) => generator.change({ kind })} />
      <View style={s.panel}>
        <GeneratorPanel generator={generator} />
      </View>
      <Button label={onUse ? 'Usar esta' : 'Copiar'} icon={onUse ? undefined : Copy} flat fullWidth haptic onPress={() => void use()} />
      <Button label="Geradas antes" variant="ghost" size="sm" icon={History} selfAlign="center" onPress={() => void generated.list().then(setPast, () => setPast([]))} />
    </>
  );
}

function Past({ items, onBack }: { items: SealedItem[]; onBack: () => void }) {
  const s = useStyles();
  const copy = useSecretCopy();
  const { session } = useVault();
  return (
    <>
      {items.length === 0 ? (
        <Text tone="tertiary">Nenhuma ainda. As que você usar ficam aqui por 30 dias, cifradas, só neste aparelho.</Text>
      ) : (
        <ListGroup still>
          {items.map((item) => {
            const password = session.openItem(item)?.password;
            return (
              <View key={item.versions[0]!.id} style={s.past}>
                <View style={s.pastText}>
                  {password ? <SecretText value={password} /> : <Text tone="tertiary">Não deu para abrir</Text>}
                  <Text variant="caption" tone="tertiary">
                    {capital(whenText(item.versions[0]!.createdAt))}
                  </Text>
                </View>
                {password && <IconButton icon={Copy} label="Copiar esta senha" variant="soft" onPress={() => void copy('Senha copiada', password)} />}
              </View>
            );
          })}
        </ListGroup>
      )}
      <Button label="Voltar ao gerador" variant="neutral" fullWidth onPress={onBack} />
    </>
  );
}

const useStyles = makeStyles((t) => ({
  panel: { minHeight: t.size.generator, gap: t.space[3.5] },
  past: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], minHeight: t.size.navRow, paddingVertical: t.space[2] },
  pastText: { flex: 1, minWidth: t.space[0] },
}));
