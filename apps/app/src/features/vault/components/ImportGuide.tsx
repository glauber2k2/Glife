// De onde vêm as senhas: o caminho em cada lugar, em passos curtos. O arquivo é reconhecido sozinho, seja qual for a escolha.
import { View } from 'react-native';

import { Card, Reveal, Text, makeStyles, usePane } from '@/shared/ui';

export const SOURCES = [
  { value: 'samsung', label: 'Samsung Pass' },
  { value: 'google', label: 'Google' },
  { value: 'other', label: 'Outro' },
] as const;
export type Source = (typeof SOURCES)[number]['value'];

const STEPS: Record<Source, string[]> = {
  samsung: [
    'Abra o Samsung Wallet, toque em Tudo e nos três pontos, em cima.',
    'Em Configurações, procure Importar/exportar dados do Samsung Pass.',
    'Escolha exportar para o telefone e crie uma senha para o arquivo.',
    'Volte aqui e escolha o arquivo, que termina em .spass.',
  ],
  google: [
    'Abra passwords.google.com no navegador.',
    'Toque na engrenagem e depois em Exportar senhas.',
    'Salve o arquivo neste aparelho.',
    'Volte aqui e escolha o arquivo, que termina em .csv.',
  ],
  other: [
    'No outro gerenciador, procure por Exportar.',
    'Escolha o formato CSV e salve neste aparelho.',
    'Volte aqui e escolha o arquivo.',
    'Um arquivo cifrado do Glife (.glifecofre) também serve.',
  ],
};

export function ImportGuide({ source }: { source: Source }) {
  const s = useStyles();
  const { flat } = usePane();
  return (
    <Card gap={s.card.gap}>
      {/* na folha o cartão não tem moldura: o respiro separa os passos das abas */}
      {flat && <View />}
      <Reveal key={source}>
        {STEPS[source].map((text, i) => (
          <View key={text} style={s.step}>
            <View style={s.number}>
              <Text variant="small" tone="accent" numeric>
                {i + 1}
              </Text>
            </View>
            <Text tone="secondary" style={s.text}>
              {text}
            </Text>
          </View>
        ))}
      </Reveal>
    </Card>
  );
}

const useStyles = makeStyles((t) => ({
  card: { gap: t.space[4] },
  step: { flexDirection: 'row', gap: t.space[3], minHeight: t.size.importStep },
  number: { width: t.size.photoBadge, height: t.size.photoBadge, borderRadius: t.radius.full, alignItems: 'center', justifyContent: 'center', backgroundColor: t.colors.accentSoft },
  text: { flex: 1 },
}));
