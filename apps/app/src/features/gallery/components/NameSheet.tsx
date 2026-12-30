import { useState } from 'react';

import { useFocusOnOpen } from '@/shared/hooks/useFocusOnOpen';
import { Button, Input, Sheet } from '@/shared/ui';

export interface NameSheetProps {
  visible: boolean;
  title: string;
  label: string;
  value: string;
  maxLength: number;
  /** pode salvar vazio (tirar a legenda) */
  optional?: boolean;
  onSave: (text: string) => Promise<boolean>;
  onClose: () => void;
}

/** Folha de um campo só: nome do álbum e legenda. */
export function NameSheet({ visible, title, onClose, ...rest }: NameSheetProps) {
  return (
    <Sheet visible={visible} onClose={onClose} title={title}>
      {/* A folha só monta o conteúdo aberta: cada abertura começa do valor atual. */}
      <Field {...rest} onClose={onClose} />
    </Sheet>
  );
}

function Field({ label, value, maxLength, optional, onSave, onClose }: Omit<NameSheetProps, 'visible' | 'title'>) {
  const [text, setText] = useState(value);
  const [busy, setBusy] = useState(false);
  const field = useFocusOnOpen();
  const clean = text.trim();
  const save = async () => {
    if (busy || (!clean && !optional)) return;
    if (clean === value) return onClose();
    setBusy(true);
    const done = await onSave(clean);
    setBusy(false);
    if (done) onClose();
  };
  return (
    <>
      <Input ref={field} label={label} value={text} onChangeText={setText} maxLength={maxLength} returnKeyType="done" onSubmitEditing={() => void save()} />
      <Button label="Salvar" fullWidth haptic loading={busy} disabled={!clean && !optional} onPress={() => void save()} />
    </>
  );
}
