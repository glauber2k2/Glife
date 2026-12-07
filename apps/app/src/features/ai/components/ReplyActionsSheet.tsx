// Segurar um balão do Glife abre esta folha: Salvar nota, Copiar e, só na última resposta, Gerar outra.
import { Copy, NotebookPen, RefreshCw } from 'lucide-react-native';

import { ListGroup, ListItem, Sheet } from '@/shared/ui';

export interface ReplyActionsSheetProps {
  visible: boolean;
  onClose: () => void;
  onSave: () => void;
  onCopy: () => void;
  /** só na última resposta */
  onRegenerate?: () => void;
}

export function ReplyActionsSheet({ visible, onClose, onSave, onCopy, onRegenerate }: ReplyActionsSheetProps) {
  const pick = (run: () => void) => () => {
    onClose();
    run();
  };
  return (
    <Sheet visible={visible} onClose={onClose} title="Resposta do Glife">
      <ListGroup>
        <ListItem icon={NotebookPen} module="notes" title="Salvar nota" onPress={pick(onSave)} />
        <ListItem icon={Copy} module="ai" title="Copiar" onPress={pick(onCopy)} />
        {onRegenerate ? <ListItem icon={RefreshCw} module="ai" title="Gerar outra" onPress={pick(onRegenerate)} /> : null}
      </ListGroup>
    </Sheet>
  );
}
