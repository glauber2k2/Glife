// Kit de recuperação: mostra e imprime o papel, depois pede um grupo sorteado para ter certeza de que ele foi guardado.
import { KIT_GROUP, KIT_GROUPS, normalizeKit } from '@glife/domain/vault';
import { Printer } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Alert, Button, Input, Text, makeStyles, useTheme, useToast } from '@/shared/ui';

import { kitDate, kitHtml, kitQr } from '../data/kitPaper';
import { vaultDevice } from '../data/vaultDevice';
import { useVault } from '../hooks/VaultProvider';
import { Problem } from './Secret';

export function KitPaper({ code, onDone }: { code: string; onDone: () => void }) {
  const s = useStyles();
  const t = useTheme();
  const toast = useToast();
  const { prompt } = useVault();
  const qr = useMemo(() => kitQr(code), [code]);
  const print = () => void prompt(() => vaultDevice.print(kitHtml(code, new Date()))).catch(() => toast({ message: 'Não deu para abrir a impressão. Copie o código à mão.' }));
  return (
    <View style={s.root}>
      <View style={s.paper}>
        <View>
          <Text variant="paneSection" style={s.ink}>
            Kit de recuperação
          </Text>
          <Text variant="caption" style={s.inkSoft}>
            Glife Senhas, {kitDate(new Date())}
          </Text>
        </View>
        <View style={s.content}>
          <Svg width={t.size.qrCode} height={t.size.qrCode} viewBox={`0 0 ${qr.size} ${qr.size}`} accessibilityLabel="QR com o código do kit">
            <Path d={qr.path} fill={t.colors.qrInk} />
          </Svg>
          <View style={s.groups} accessible accessibilityLabel={`Código do kit: ${code.split('').join(' ')}`}>
            {code.split('-').map((g, i) => (
              <View key={i} style={s.group}>
                <Text variant="micro" style={[s.inkSoft, s.number]}>
                  {i + 1}
                </Text>
                <Text variant="secret" style={s.ink}>
                  {g}
                </Text>
              </View>
            ))}
          </View>
        </View>
      </View>
      <Button label="Imprimir ou salvar em PDF" variant="secondary" icon={Printer} fullWidth onPress={print} />
      <Alert tone="neutral">{`Guarde fora do celular. Sem impressora, copie os ${KIT_GROUPS} grupos num papel. Quem tiver este código e o seu backup abre o cofre.`}</Alert>
      <Button label="Já guardei" fullWidth flat onPress={onDone} />
    </View>
  );
}

export function KitCheck({ code, group, busy, problem, onDone, onShow }: { code: string; /** de 1 a 9 */ group: number; busy?: boolean; problem?: string | null; onDone: () => void; onShow: () => void }) {
  const s = useStyles();
  const [text, setText] = useState('');
  const [wrong, setWrong] = useState(false);
  const typed = normalizeKit(text);
  const check = () => {
    const ok = typed === code.split('-')[group - 1];
    setWrong(!ok);
    if (ok) onDone();
  };
  return (
    <View style={s.root}>
      <Input
        label={`Grupo ${group}`}
        value={text}
        onChangeText={(v) => {
          setText(v);
          setWrong(false);
        }}
        placeholder="4 letras e números"
        maxLength={KIT_GROUP + 1}
        autoCapitalize="characters"
        autoCorrect={false}
        autoComplete="off"
        importantForAutofill="no"
        invalid={wrong}
        returnKeyType="go"
        onSubmitEditing={() => typed.length === KIT_GROUP && !busy && check()}
      />
      {wrong && <Problem>{`Não bate com o grupo ${group}. Confira no papel.`}</Problem>}
      {problem && <Problem>{problem}</Problem>}
      <Button label="Conferir" fullWidth flat loading={busy} disabled={typed.length !== KIT_GROUP} onPress={check} />
      <Button label="Ver o kit de novo" variant="ghost" size="sm" disabled={busy} onPress={onShow} />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: { gap: t.space[3.5] },
  // O papel é claro nos dois temas, como o que sai na impressora.
  paper: { backgroundColor: t.colors.qrPaper, borderRadius: t.radius.card, padding: t.space[4.5], gap: t.space[3.5], borderWidth: t.hairline, borderColor: t.colors.border },
  ink: { color: t.colors.qrInk },
  inkSoft: { color: t.colors.qrInk, opacity: t.opacity.caption },
  content: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: t.space[4] },
  groups: { flex: 1, minWidth: t.size.qrCode, flexDirection: 'row', flexWrap: 'wrap', rowGap: t.space[1], columnGap: t.space[3] },
  group: { flexDirection: 'row', alignItems: 'baseline', gap: t.space[1.5] },
  number: { width: t.space[2] },
}));
