// Campos opcionais de prazo e taxa, iguais no cadastro e na edição de um ativo manual.
import { ASSET_RATE_MAX, LIQUIDITIES, LIQUIDITY_LABELS } from '@glife/domain/finance';
import { View } from 'react-native';

import { Chip, DateInput, Input, Text, makeStyles } from '@/shared/ui';

import type { AssetTerms } from './assetTerms';

export function AssetTermsFields({ value, onChange }: { value: AssetTerms; onChange: (t: AssetTerms) => void }) {
  const s = useStyles();
  return (
    <View style={s.group}>
      <Text variant="label" tone="tertiary">
        Prazo e taxa (opcional)
      </Text>
      <Input label="Taxa" value={value.rate} onChangeText={(rate) => onChange({ ...value, rate })} maxLength={ASSET_RATE_MAX} placeholder="Ex.: 120% do CDI" />
      <DateInput clearable label="Vencimento" value={value.maturity} onChange={(maturity) => onChange({ ...value, maturity })} />
      <Text variant="small" tone="secondary">
        Em quanto tempo dá para resgatar?
      </Text>
      <View style={s.chips}>
        {LIQUIDITIES.map((l) => (
          <Chip key={l} label={LIQUIDITY_LABELS[l]} size="sm" selected={value.liquidity === l} onPress={() => onChange({ ...value, liquidity: value.liquidity === l ? null : l })} />
        ))}
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  group: { gap: t.space[2.5] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
}));
