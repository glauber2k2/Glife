// Ações da seleção múltipla de notas (protótipo `notas`, estado "Seleção"): Mover · Tags · Fixar · Exportar · Lixeira.
import { FileDown, FolderInput, Pin, PinOff, Tag as TagIcon, Trash2 } from 'lucide-react-native';

import { SelectionBar as Bar } from '@/shared/ui';

export type BulkAction = 'move' | 'tags' | 'pin' | 'export' | 'trash';

export function SelectionBar({
  disabled,
  pinLabel,
  onAction,
}: {
  disabled: boolean;
  /** "Desafixar" quando todas as selecionadas já estão fixadas */
  pinLabel: 'Fixar' | 'Desafixar';
  onAction: (action: BulkAction) => void;
}) {
  return (
    <Bar
      disabled={disabled}
      actions={[
        { label: 'Mover', icon: FolderInput, onPress: () => onAction('move') },
        { label: 'Tags', icon: TagIcon, onPress: () => onAction('tags') },
        { label: pinLabel, icon: pinLabel === 'Desafixar' ? PinOff : Pin, onPress: () => onAction('pin') },
        { label: 'Exportar', icon: FileDown, onPress: () => onAction('export') },
        { label: 'Lixeira', icon: Trash2, onPress: () => onAction('trash') },
      ]}
    />
  );
}
