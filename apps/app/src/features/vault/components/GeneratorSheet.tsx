// Gerador de senhas e frases. O que for usado fica guardado, cifrado, por 30 dias neste aparelho.
import { GENERATOR_DEFAULTS, PASSWORD_MAX, PASSWORD_MIN, blankContent, generatePassword, generatePhrase, strength, type GeneratorOptions, type SealedItem } from '@glife/domain/vault';
import { Copy, History, RefreshCw } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, IconButton, ListGroup, NavRow, ProgressBar, SegmentedControl, Sheet, Slider, Switch, Tag, Text, makeStyles } from '@/shared/ui';

import { randomBytes } from '../data/services';
import { capital, whenText } from '../data/vaultText';
import { useSecretCopy } from '../hooks/useSecretCopy';
import { useVault } from '../hooks/VaultProvider';
import { SecretText } from './Secret';

type Kind = 'senha' | 'frase';
const KINDS = [
  { value: 'senha', label: 'Senha' },
  { value: 'frase', label: 'Frase' },
] as const;
const WORDS_MIN = 4;
const WORDS_MAX = 8;
export const STRENGTH = {
  weak: { label: 'Fraca', tone: 'danger', value: 0.28 },
  fair: { label: 'Boa', tone: 'warning', value: 0.6 },
  strong: { label: 'Muito forte', tone: 'success', value: 1 },
} as const;
const BAR = { weak: 'danger', fair: 'accent', strong: 'success' } as const;
const SWITCHES = [
  ['upper', 'Letras maiúsculas'],
  ['digits', 'Números'],
  ['symbols', 'Símbolos'],
  ['avoidSimilar', 'Sem letras parecidas, como l e I'],
] as const satisfies readonly (readonly [keyof GeneratorOptions, string])[];

const draw = (kind: Kind, options: GeneratorOptions, words: number) => (kind === 'senha' ? generatePassword(options, randomBytes) : generatePhrase(words, randomBytes));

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
  const { session, generated } = useVault();
  const [kind, setKind] = useState<Kind>('senha');
  const [options, setOptions] = useState<GeneratorOptions>({ ...GENERATOR_DEFAULTS, avoidSimilar: true });
  const [words, setWords] = useState(5);
  const [value, setValue] = useState(() => draw('senha', { ...GENERATOR_DEFAULTS, avoidSimilar: true }, 5));
  const [past, setPast] = useState<SealedItem[] | null>(null);
  const level = strength(value);

  const change = (next: { kind?: Kind; options?: Partial<GeneratorOptions>; words?: number }) => {
    const k = next.kind ?? kind;
    const o = { ...options, ...next.options };
    const w = next.words ?? words;
    setKind(k);
    setOptions(o);
    setWords(w);
    setValue(draw(k, o, w));
  };
  const use = async () => {
    // Guarda antes de usar: se o formulário se perder, ela ainda está em "Geradas antes".
    try {
      await generated.add(session.sealVersion(null, { ...blankContent('login', new Date().toISOString()), password: value }));
    } catch {
      // Sem a cópia, a senha ainda vai para o campo ou para a área de transferência.
    }
    onClose();
    if (onUse) onUse(value);
    else void copy('Senha copiada', value);
  };

  if (past)
    return (
      <>
        {past.length === 0 ? (
          <Text tone="tertiary">Nenhuma ainda. As que você usar ficam aqui por 30 dias, cifradas, só neste aparelho.</Text>
        ) : (
          <ListGroup still>
            {past.map((item) => {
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
        <Button label="Voltar ao gerador" variant="neutral" fullWidth onPress={() => setPast(null)} />
      </>
    );
  return (
    <>
      <View style={s.result} accessibilityLiveRegion="polite">
        <View style={s.value}>
          <SecretText value={value} />
        </View>
        <View style={s.level}>
          <View style={s.grow}>
            <ProgressBar value={STRENGTH[level].value} tone={BAR[level]} thickness="thin" label={`Força: ${STRENGTH[level].label}`} />
          </View>
          <Tag label={STRENGTH[level].label} tone={STRENGTH[level].tone} small />
        </View>
      </View>
      <SegmentedControl label="Tipo" shape="block" options={KINDS} value={kind} onChange={(k) => change({ kind: k })} />
      <View style={s.slider}>
        <View style={s.sliderLabel}>
          <Text>{kind === 'senha' ? 'Tamanho' : 'Palavras'}</Text>
          <Text variant="amount" numeric>
            {kind === 'senha' ? options.length : words}
          </Text>
        </View>
        {kind === 'senha' ? (
          <Slider label="Tamanho da senha" value={options.length} min={PASSWORD_MIN} max={PASSWORD_MAX} step={1} onChange={(length) => change({ options: { length } })} />
        ) : (
          <Slider label="Quantas palavras" value={words} min={WORDS_MIN} max={WORDS_MAX} step={1} onChange={(n) => change({ words: n })} />
        )}
      </View>
      {kind === 'senha' && (
        <ListGroup still>
          {SWITCHES.map(([key, label]) => (
            <NavRow key={key} label={label} trailing={<Switch label={label} value={options[key]} onChange={(on) => change({ options: { [key]: on } })} />} />
          ))}
        </ListGroup>
      )}
      <View style={s.pair}>
        <Button label="Outra" variant="neutral" icon={RefreshCw} grow onPress={() => change({})} />
        <Button label={onUse ? 'Usar esta' : 'Copiar'} flat grow onPress={() => void use()} />
      </View>
      <Button label="Geradas antes" variant="ghost" size="sm" icon={History} selfAlign="center" onPress={() => void generated.list().then(setPast, () => setPast([]))} />
    </>
  );
}

const useStyles = makeStyles((t) => ({
  result: { backgroundColor: t.colors.bg, borderRadius: t.radius.field, padding: t.space[4], gap: t.space[3] },
  // Duas linhas sempre: trocar a senha não empurra os controles.
  value: { minHeight: t.type.secret.lineHeight * 2, justifyContent: 'center' },
  level: { flexDirection: 'row', alignItems: 'center', gap: t.space[3] },
  grow: { flex: 1 },
  slider: { gap: t.space[2] },
  sliderLabel: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  pair: { flexDirection: 'row', gap: t.space[2.5] },
  past: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], minHeight: t.size.navRow, paddingVertical: t.space[2] },
  pastText: { flex: 1, minWidth: t.space[0] },
}));
