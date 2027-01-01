// "Sair deste aparelho" com senhas que o servidor ainda não tem: nada se perde (a cópia cifrada fica guardada), mas avisa.
import { useCallback, useRef, useState, type ReactNode } from 'react';

import { Button, Dialog, Text } from '@/shared/ui';

import { useVaultMaybe } from './VaultProvider';

export function useVaultExit(): { confirm(): Promise<boolean>; element: ReactNode } {
  const vault = useVaultMaybe();
  const [count, setCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState(false);
  const answer = useRef<((leave: boolean) => void) | null>(null);

  const finish = (leave: boolean) => {
    answer.current?.(leave);
    answer.current = null;
    setOpen(false);
    setSending(false);
  };

  const confirm = useCallback(async () => {
    const waiting = (await vault?.repo.unsent())?.length ?? 0;
    if (!waiting) return true;
    setCount(waiting);
    setFailed(false);
    setOpen(true);
    return new Promise<boolean>((resolve) => (answer.current = resolve));
  }, [vault]);

  const send = async () => {
    setSending(true);
    setFailed(false);
    const left = await vault?.resend().catch(() => count);
    if (!answer.current) return;
    if (!left) return finish(true);
    setSending(false);
    setCount(left);
    setFailed(true);
  };

  const one = count === 1;
  const element = (
    <Dialog
      visible={open}
      onClose={() => finish(false)}
      title={one ? '1 mudança do cofre não foi enviada' : `${count} mudanças do cofre não foram enviadas`}
      message={`Se sair agora, ${one ? 'ela fica guardada e cifrada' : 'elas ficam guardadas e cifradas'} neste aparelho até você entrar de novo. Nos outros, ${one ? 'não aparece' : 'não aparecem'}.`}
    >
      {failed && (
        <Text variant="caption" tone="danger">
          Não deu para enviar agora. Confira a internet e tente de novo.
        </Text>
      )}
      <Button label="Enviar e sair" loading={sending} onPress={() => void send()} />
      <Button label="Sair assim mesmo" variant="neutral" disabled={sending} onPress={() => finish(true)} />
    </Dialog>
  );
  return { confirm, element };
}
