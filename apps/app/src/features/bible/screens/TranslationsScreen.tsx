// Traduções da Bíblia: as que vêm no app (com o crédito da licença) e as importadas pelo usuário, que ficam só neste
// aparelho (nunca sobem ao servidor). Importar: escolher os arquivos (USFM, um livro por arquivo, ou o JSON do
// importador), dar sigla e nome; tudo ou nada, com o motivo quando recusa.
import { getBook, parseTranslationFiles, type ImportedFile, type Translation } from '@glife/domain/bible';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { BookOpen, Download, Pause, Play, Trash2 } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Platform, View } from 'react-native';

import { errorText } from '@/shared/lib/errorText';
import { Alert, BackHeader, Button, Dialog, IconButton, Input, ListGroup, ListItem, Screen, Section, Sheet, Text, makeStyles, useTheme, useToast } from '@/shared/ui';

import { useBibleText } from '../hooks/BibleData';
import { DOWNLOAD_CHAPTERS, type DownloadProgress } from '../data/offlineDownloads';
import { DOWNLOADABLE_TRANSLATIONS } from '../data/translationCatalog';

/** Lê o texto dos arquivos escolhidos (no web pelo `File` do navegador; no aparelho pela cópia em cache). */
async function readPicked(assets: readonly DocumentPicker.DocumentPickerAsset[]): Promise<ImportedFile[]> {
  return Promise.all(
    assets.map(async (a) => ({
      name: a.name,
      text: Platform.OS === 'web' && a.file ? await a.file.text() : await new File(a.uri).text(),
    })),
  );
}

export function TranslationsScreen() {
  const s = useStyles();
  const theme = useTheme();
  const toast = useToast();
  const { translations, translation, setTranslation, imported, downloads, textIndex, bundledAbbrs, refreshTranslations } = useBibleText();
  const [files, setFiles] = useState<ImportedFile[] | null>(null);
  const [abbr, setAbbr] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<Translation | null>(null);
  const [saved, setSaved] = useState<Record<string, number>>({});
  const [transfer, setTransfer] = useState<(DownloadProgress & { id: string; pausing: boolean }) | null>(null);
  const controller = useRef<AbortController | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    let active = true;
    void Promise.all(DOWNLOADABLE_TRANSLATIONS.map(async (t) => [t.id, await downloads.progress(t.id)] as const)).then(
      (entries) => active && setSaved((current) => ({ ...Object.fromEntries(entries), ...current })),
      () => undefined,
    );
    return () => { active = false; mounted.current = false; controller.current?.abort(); };
  }, [downloads]);

  const download = async (id: string) => {
    if (controller.current) return;
    const run = new AbortController();
    controller.current = run;
    setTransfer({ id, done: saved[id] ?? 0, total: DOWNLOAD_CHAPTERS, book: '', chapter: 0, pausing: false });
    try {
      const t = await downloads.download(id, (progress) => {
        if (!mounted.current) return;
        setSaved((current) => ({ ...current, [id]: progress.done }));
        setTransfer({ id, ...progress, pausing: run.signal.aborted });
      }, run.signal);
      textIndex.drop(t.id);
      refreshTranslations();
      if (mounted.current) {
        setTranslation(t.id);
        toast({ message: `${t.abbr} pronta para ler e pesquisar sem internet.` });
      }
    } catch (e) {
      if (mounted.current && !run.signal.aborted) toast({ message: `Download pausado: ${errorText(e)} O progresso foi salvo.` });
    } finally {
      if (controller.current === run) controller.current = null;
      if (mounted.current) setTransfer(null);
    }
  };

  const pick = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({ multiple: true, copyToCacheDirectory: true, type: '*/*' });
      if (res.canceled || !res.assets.length) return;
      setFiles(await readPicked(res.assets));
    } catch (e) {
      toast({ message: `Não deu para ler os arquivos: ${errorText(e)}` });
    }
  };

  const confirm = async () => {
    if (!files) return;
    setBusy(true);
    try {
      const data = parseTranslationFiles(files, { abbr, name });
      const t = await imported.importTranslation(data, bundledAbbrs);
      refreshTranslations();
      setTranslation(t.id);
      setFiles(null);
      setAbbr('');
      setName('');
      toast({ message: `${t.name} importada · ${data.books.length} ${data.books.length === 1 ? 'livro' : 'livros'}` });
    } catch (e) {
      toast({ message: `Não deu para importar: ${errorText(e)}` });
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!removing) return;
    const t = removing;
    setRemoving(null);
    try {
      await imported.removeTranslation(t.id);
      setSaved((current) => ({ ...current, [t.id]: 0 }));
      textIndex.drop(t.id);
      refreshTranslations();
      toast({ message: `${t.name} removida deste aparelho` });
    } catch (e) {
      toast({ message: `Não deu para remover: ${errorText(e)}` });
    }
  };

  const bundled = translations.filter((t) => t.source === 'bundled');
  const mine = translations.filter((t) => t.source === 'imported' || t.source === 'downloaded');
  const available = DOWNLOADABLE_TRANSLATIONS.filter((t) => !translations.some((installed) => installed.abbr === t.abbr));

  return (
    <Screen header={<BackHeader title="Traduções" fallback="/biblia" backLabel="Bíblia" />}>
      <Section title="Vêm no app">
        <ListGroup>
          {bundled.map((t) => (
            <ListItem
              key={t.id}
              icon={BookOpen}
              module="bible"
              title={`${t.name} · ${t.abbr}`}
              subtitle={t.credit ?? undefined}
              onPress={() => setTranslation(t.id)}
              trailing={t.id === translation.id ? <Text variant="caption" tone="accent">Em uso</Text> : undefined}
            />
          ))}
        </ListGroup>
      </Section>

      {available.length > 0 && (
        <Section title="Baixar para usar offline">
          <Text variant="small" tone="tertiary">A internet é usada uma única vez para baixar. Depois, leitura e busca funcionam no aparelho, mesmo sem conexão. Se pausar, você pode continuar de onde parou.</Text>
          <ListGroup>
            {available.map((t) => (
              <ListItem
                key={t.id}
                icon={BookOpen}
                module="bible"
                title={`${t.name} · ${t.abbr}`}
                subtitle={transfer?.id === t.id
                  ? `${transfer.done}/${transfer.total} capítulos · ${transfer.pausing ? 'Pausando…' : getBook(transfer.book)?.name ?? 'Preparando…'}`
                  : saved[t.id] ? `${saved[t.id]}/${DOWNLOAD_CHAPTERS} capítulos salvos` : '66 livros · leitura e busca offline'}
                trailing={transfer?.id === t.id
                  ? <IconButton icon={Pause} label={transfer.pausing ? `Pausando ${t.abbr}` : `Pausar ${t.abbr}`} size={theme.touch.minTarget} variant="soft" disabled={transfer.pausing} onPress={() => { controller.current?.abort(); setTransfer((current) => current ? { ...current, pausing: true } : null); }} />
                  : <IconButton icon={saved[t.id] ? Play : Download} label={`${saved[t.id] ? 'Continuar' : 'Baixar'} ${t.abbr}`} size={theme.touch.minTarget} variant="tonal" disabled={!!transfer || busy} onPress={() => void download(t.id)} />}
              />
            ))}
          </ListGroup>
        </Section>
      )}

      <Section title="Neste aparelho · offline">
        {mine.length > 0 && (
          <ListGroup>
            {mine.map((t) => (
              <ListItem
                key={t.id}
                icon={BookOpen}
                module="bible"
                title={`${t.name} · ${t.abbr}`}
                subtitle={t.id === translation.id ? 'Em uso' : 'Tocar para usar'}
                onPress={() => setTranslation(t.id)}
                trailing={<IconButton icon={Trash2} label={`Remover ${t.name}`} variant="ghost" disabled={!!transfer || busy} onPress={() => setRemoving(t)} />}
              />
            ))}
          </ListGroup>
        )}
        <Alert tone="info">
          Fica só neste aparelho, nunca vai para o servidor. Use apenas traduções que você tem direito de usar. Formatos: USFM (um
          livro por arquivo; dá para escolher vários) ou o JSON do importador do Glife.
        </Alert>
        <Button label="Importar tradução" icon={Download} variant="secondary" disabled={!!transfer || busy} onPress={() => void pick()} />
      </Section>

      <Sheet visible={files !== null} onClose={() => !busy && setFiles(null)} title="Importar tradução" subtitle={files ? `${files.length} ${files.length === 1 ? 'arquivo' : 'arquivos'}` : undefined}>
        <View style={s.form}>
          <Input label="Sigla" placeholder="NVI" value={abbr} onChangeText={setAbbr} autoCapitalize="characters" autoCorrect={false} maxLength={8} />
          <Input label="Nome" placeholder="Nova Versão Internacional" value={name} onChangeText={setName} maxLength={60} />
          <Button label={busy ? 'Importando…' : 'Importar'} disabled={busy || !abbr.trim() || !name.trim()} onPress={() => void confirm()} />
        </View>
      </Sheet>

      <Dialog
        visible={removing !== null}
        onClose={() => setRemoving(null)}
        title={`Remover ${removing?.name ?? ''}?`}
        message="O texto sai deste aparelho. Suas marcações e notas continuam (são presas à referência)."
        actions={
          <>
            <Button label="Cancelar" variant="neutral" grow onPress={() => setRemoving(null)} />
            <Button label="Remover" variant="danger" grow onPress={() => void remove()} />
          </>
        }
      />
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  form: { gap: t.space[4] },
}));
