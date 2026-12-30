// "Sair deste aparelho" com fotos na fila: pergunta antes, porque sair apaga o que não subiu.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

import { Button, Dialog, Text } from '@/shared/ui';

import { galleryExit } from '../data/exit';
import { exitQuestion, exitStatus } from '../data/photoState';
import { useGalleryExit } from './GalleryData';

const NOT_ALL_SENT = 'Não deu para enviar todas agora. Tente de novo ou saia sem elas.';

export function useSignOutGuard(): { confirm(): Promise<boolean>; element: ReactNode } {
  const { queue, session, online } = useGalleryExit();
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState(0);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const answer = useRef<((leave: boolean) => void) | null>(null);

  const finish = useCallback((leave: boolean) => {
    answer.current?.(leave);
    answer.current = null;
    setOpen(false);
    setSending(false);
  }, []);

  const confirm = useCallback(async () => {
    galleryExit.discardPending(false);
    const waiting = session ? await session.pending() : 0;
    if (!waiting) return true;
    setCount(waiting);
    setNotice(null);
    setOpen(true);
    return new Promise<boolean>((resolve) => (answer.current = resolve));
  }, [session]);

  // A conta acompanha o envio: a fila mudou, conta de novo (inclui as que ainda estão sendo preparadas).
  useEffect(() => {
    if (!open || !session) return;
    let current = true;
    void session.pending().then((n) => current && n > 0 && setCount(n), () => undefined);
    return () => {
      current = false;
    };
  }, [open, session, queue]);

  const send = async () => {
    if (!session) return;
    setSending(true);
    setNotice(null);
    const done = await session.sendAll().catch(() => false);
    if (!answer.current) return; // fechou a pergunta enquanto enviava: fica
    if (done) finish(true);
    else {
      setSending(false);
      setNotice(NOT_ALL_SENT);
    }
  };
  const lose = () => {
    galleryExit.discardPending(true);
    finish(true);
  };

  const { title, canSend, reason } = exitQuestion(count, exitStatus(queue ?? [], online));
  const element = (
    <Dialog visible={open} onClose={() => finish(false)} title={title} message={reason}>
      {notice && (
        <Text variant="caption" tone="danger">
          {notice}
        </Text>
      )}
      <Button label="Enviar e sair" loading={sending} disabled={!canSend} onPress={() => void send()} />
      <Button label="Sair e perder as fotos" variant="danger" disabled={sending} onPress={lose} />
    </Dialog>
  );
  return { confirm, element };
}
