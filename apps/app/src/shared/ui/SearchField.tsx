import { Search, X } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { Icon } from './Icon';
import { useSurface } from './surface';
import { makeStyles, useTheme } from './theme';
import { noFocusRing } from './webStyles';

export interface SearchFieldProps {
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
  /** Enter / botão de busca do teclado */
  onSubmit?: () => void;
  /** mostra botão circular de limpar quando há texto */
  clearable?: boolean;
  /** pill (padrão) ou field (cantos 16, faixa de ferramentas de busca) */
  shape?: 'pill' | 'field';
}

/** Busca de 48 px (branca no fundo), ícone à esquerda; anel cobalto no foco. */
export function SearchField({ value, onChangeText, placeholder = 'Buscar', autoFocus, onSubmit, clearable = false, shape = 'pill' }: SearchFieldProps) {
  const s = useStyles();
  const t = useTheme();
  const [focused, setFocused] = useState(false);
  const surface = useSurface();
  return (
    <View style={[s.root, shape === 'field' && s.field, clearable && s.clearPad, surface === 'card' && s.onCard, focused && s.focused]}>
      <Icon icon={Search} size={t.icon.small} color={focused ? 'accentInk' : 'textTertiary'} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={t.colors.textTertiary}
        selectionColor={t.colors.accent}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        accessibilityLabel={placeholder}
        returnKeyType="search"
        autoFocus={autoFocus}
        onSubmitEditing={onSubmit}
        autoCorrect={false}
        style={[s.input, noFocusRing]}
      />
      {clearable && value.length > 0 && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Limpar busca"
          onPress={() => onChangeText('')}
          style={s.clearBtn}
        >
          <Icon icon={X} size={t.icon.small} color="textSecondary" />
        </Pressable>
      )}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[2] + t.space[0.5],
    height: t.size.search,
    paddingHorizontal: t.space[4],
    borderRadius: t.radius.full,
    backgroundColor: t.colors.card,
  },
  field: { borderRadius: t.radius.field, paddingLeft: t.space[3.5] },
  clearPad: { paddingRight: t.space[1.5] },
  clearBtn: {
    width: t.size.iconButtonSmall,
    height: t.size.iconButtonSmall,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.track,
    alignItems: 'center',
    justifyContent: 'center',
  },
  onCard: { backgroundColor: t.colors.bg },
  focused: { boxShadow: `0px 0px 0px ${t.field.ring}px ${t.colors.accent}, 0px 0px 0px ${t.field.ring + t.field.halo}px ${t.colors.tonal}` },
  input: {
    flex: 1,
    minWidth: 0,
    height: '100%',
    color: t.colors.text,
    fontFamily: t.type.body.font,
    fontSize: t.type.item.fontSize,
  },
}));
