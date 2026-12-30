import type { MediaItem } from '@glife/domain/gallery';
import { Download } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

import { Button, Dialog, ProgressBar, Sheet, Text, useTheme, useToast } from '@/shared/ui';

import { collectPhotos, exportProblem, savedText, type ExportFile } from '../data/exportPhotos';
import { saveFiles, savesToDevice, shareFiles, type Shared } from '../data/savePhoto';
import { usePhotoLoader } from './GalleryData';

type Step = { kind: 'busy'; done: number; total: number } | { kind: 'ready'; files: ExportFile[]; missing: string | null };

/** Enviar e baixar: junta as fotos (com "Cancelar"), entrega ao sistema e diz o que ficou de fora. */
export function useExport(): { share: (media: MediaItem[]) => void; save: (media: MediaItem[]) => void; element: ReactNode } {
  const loader = usePhotoLoader();
  const toast = useToast();
  const t = useTheme();
  const [step, setStep] = useState<Step>({ kind: 'busy', done: 0, total: 0 });
  const [open, setOpen] = useState(false);
  const [missing, setMissing] = useState<{ text: string; open: boolean }>({ text: '', open: false });
  const [sending, setSending] = useState(false);
  const job = useRef<AbortController | null>(null);
  useEffect(() => () => job.current?.abort(), []);

  const close = useCallback(() => {
    job.current?.abort();
    setOpen(false);
  }, []);

  const finish = useCallback(
    (result: Shared, files: ExportFile[], left: string | null) => {
      if (result === 'needs_tap') {
        setStep({ kind: 'ready', files, missing: left });
        setOpen(true);
        return;
      }
      setOpen(false);
      if (left) setMissing({ text: left, open: true });
      else if (result === 'saved') toast({ message: savedText(files.length, savesToDevice), icon: Download });
    },
    [toast],
  );

  const run = useCallback(
    async (media: MediaItem[], deliver: (files: ExportFile[], signal: AbortSignal) => Promise<Shared>) => {
      if (!loader || !media.length) return;
      const tooMany = exportProblem({ asked: media.length, missing: 0 });
      if (tooMany) return toast({ message: tooMany });
      job.current?.abort();
      const { signal } = (job.current = new AbortController());
      setStep({ kind: 'busy', done: 0, total: media.length });
      // Poucas fotos do aparelho ficam prontas na hora: a folha só aparece se demorar.
      const slow = setTimeout(() => setOpen(true), t.motion.gentle);
      try {
        const { files, missing: count } = await collectPhotos(media, loader.load, (done) => setStep({ kind: 'busy', done, total: media.length }), signal);
        if (signal.aborted) return;
        const left = exportProblem({ asked: media.length, missing: count });
        const result = files.length ? await deliver(files, signal) : 'cancelled';
        clearTimeout(slow);
        if (!signal.aborted) finish(result, files, left);
      } catch (e) {
        console.warn('Galeria: falha ao enviar ou baixar', e instanceof Error ? e.name : '');
        if (signal.aborted) return;
        setOpen(false);
        toast({ message: 'Não deu para preparar as fotos. Tente de novo.' });
      } finally {
        clearTimeout(slow);
      }
    },
    [loader, toast, finish, t],
  );

  const send = () => {
    if (step.kind !== 'ready' || sending) return;
    const { files, missing: left } = step;
    setSending(true);
    void shareFiles(files, { tapped: true, signal: job.current?.signal }).finally(() => setSending(false)).then(
      (result) => finish(result, files, left),
      () => {
        setOpen(false);
        toast({ message: 'Não deu para enviar as fotos. Tente de novo.' });
      },
    );
  };

  const element = (
    <>
      <Sheet visible={open} onClose={close} title={step.kind === 'ready' ? 'Suas fotos estão prontas' : 'Preparando as fotos'}>
        {step.kind === 'busy' ? (
          <>
            <Text tone="secondary" numeric accessibilityLiveRegion="polite">
              {`${Math.min(step.done + 1, step.total)} de ${step.total}`}
            </Text>
            <ProgressBar value={step.total ? step.done / step.total : 0} tone="accent" label="Preparando as fotos" />
            <Button label="Cancelar" variant="neutral" fullWidth onPress={close} />
          </>
        ) : (
          <>
            <Text tone="secondary">Falta só escolher para onde elas vão.</Text>
            <Button label="Enviar" fullWidth loading={sending} onPress={send} />
          </>
        )}
      </Sheet>
      <Dialog
        visible={missing.open}
        onClose={() => setMissing((m) => ({ ...m, open: false }))}
        title="Ficou foto de fora"
        message={missing.text}
        actions={<Button label="Entendi" variant="secondary" grow onPress={() => setMissing((m) => ({ ...m, open: false }))} />}
      />
    </>
  );
  return {
    share: (media) => void run(media, (files, signal) => shareFiles(files, { signal })),
    save: (media) => void run(media, saveFiles),
    element,
  };
}
