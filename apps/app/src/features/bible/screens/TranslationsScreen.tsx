// Traduções (protótipo Bíblia, 06/12/2026): "Neste aparelho" (escolher a em uso, com a sigla num bloco) e "Baixar"
// (barra de progresso, pausar e continuar), com os créditos no fim. No "…": importar uma tradução (USFM, um livro por
// arquivo, ou o JSON do importador; fica só neste aparelho, tudo ou nada) e remover as baixadas ou importadas.
import { getBook, parseTranslationFiles, type ImportedFile, type Translation } from '@glife/domain/bible';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { Download, FileUp, Pause, Play, Trash2 } from 'lucide-react-native';
import { useState, useSyncExternalStore } from 'react';
import { Platform, View } from 'react-native';

import { errorText } from '@/shared/lib/errorText';
import { Alert, Button, Dialog, IconButton, Input, ListGroup, ProgressBar, Radio, SectionHeader, Sheet, Text, makeStyles, moduleColors, moduleHue, useTheme, useToast, Block, Card, Columns, OverflowMenu, type OverflowMenuItem } from '@/shared/ui';

import { BibleRow } from '../components/BibleRow';
import { BibleScaffold } from '../components/BibleScaffold';

import { useBibleText } from '../hooks/BibleData';
import { useChapter } from '../hooks/useChapter';
import { DOWNLOAD_CHAPTERS } from '../data/offlineDownloads';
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
  const { translations, translation, setTranslation, imported, downloadController, textIndex, bundledAbbrs, refreshTranslations, last } = useBibleText();
  const { ready, saved, transfer, error } = useSyncExternalStore(downloadController.subscribe, downloadController.getSnapshot, downloadController.getSnapshot);
  const [files, setFiles] = useState<ImportedFile[] | null>(null);
  const [abbr, setAbbr] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<Translation | null>(null);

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
    setBusy(true);
    try {
      await imported.removeTranslation(t.id);
      await downloadController.refreshSaved();
      textIndex.drop(t.id);
      refreshTranslations();
      toast({ message: `${t.name} removida deste aparelho` });
    } catch (e) {
      toast({ message: `Não deu para remover: ${errorText(e)}` });
    } finally {
      setBusy(false);
    }
  };

  const installed = translations.filter((t) => t.source === 'bundled' || t.source === 'imported' || t.source === 'downloaded');
  const removable = translations.filter((t) => t.source === 'imported' || t.source === 'downloaded');
  const available = DOWNLOADABLE_TRANSLATIONS.filter((t) => !translations.some((x) => x.abbr === t.abbr));
  const credits = translations.map((t) => t.credit).filter((c): c is string => !!c);
  const pink = moduleColors(moduleHue.bible, theme.scheme);
  const where = last ?? { book: 'JHN', chapter: 3 };
  const preview = useChapter(translation.id, where.book, where.chapter);
  const sample = preview.status === 'ready' ? preview.verses.slice(0, 3).filter(Boolean) : [];
  const locked = !ready || !!transfer || busy;
  const menu: OverflowMenuItem[] = [
    { label: 'Importar tradução', icon: FileUp, onPress: () => !locked && void pick() },
    ...removable.map((t) => ({ label: `Remover ${t.abbr}`, icon: Trash2, destructive: true, onPress: () => !locked && setRemoving(t) })),
  ];
  const abbrBlock = (abbr: string, on: boolean) => (
    <View style={[s.abbr, { backgroundColor: theme.colors.bg }]}>
      <Text variant={abbr.length > 4 ? 'abbrLong' : 'verseNumber'} style={[{ color: on ? pink.strong : theme.colors.textSecondary }]} numberOfLines={1}>
        {abbr}
      </Text>
    </View>
  );

  return (
    <BibleScaffold title="Traduções" origin="Bíblia" still actions={<OverflowMenu items={menu} />}>
      <Columns
        side={
          <>
            {available.length > 0 && (
              <Block>
                <SectionHeader title="Baixar" meta="Precisa de internet" />
                {error && <Alert tone="info">{error.message} O progresso foi salvo. Toque em continuar para tentar novamente.</Alert>}
                <ListGroup>
                  {available.map((t) => {
                    const running = transfer?.id === t.id;
                    const done = running ? transfer.done : (saved[t.id] ?? 0);
                    const pct = Math.round((done / (running ? transfer.total : DOWNLOAD_CHAPTERS)) * 100);
                    return (
                      <BibleRow
                        key={t.id}
                        lead={abbrBlock(t.abbr, false)}
                        title={t.name}
                        below={
                          running || done > 0 ? (
                            <View style={s.progress}>
                              <View style={s.grow}>
                                <ProgressBar value={pct / 100} tone="accent" thickness="thin" label={`${t.abbr}: ${pct}%`} />
                              </View>
                              <Text variant="micro" tone="tertiary" numeric>
                                {running && transfer.pausing ? 'Pausando…' : `${pct}%`}
                              </Text>
                            </View>
                          ) : undefined
                        }
                        meta="66 livros · leitura e busca offline"
                        trailing={
                          running ? (
                            <IconButton icon={Pause} label={transfer.pausing ? `Pausando ${t.abbr}` : `Pausar ${t.abbr}`} size={theme.touch.minTarget} variant="tonal" disabled={transfer.pausing} onPress={() => void downloadController.pause()} />
                          ) : (
                            <IconButton icon={done ? Play : Download} label={`${done ? 'Continuar' : 'Baixar'} ${t.abbr}`} size={theme.touch.minTarget} variant="tonal" disabled={locked} onPress={() => void downloadController.start(t.id)} />
                          )
                        }
                      />
                    );
                  })}
                </ListGroup>
              </Block>
            )}
            <Button label="Importar tradução" icon={FileUp} variant="secondary" size="compact" disabled={locked} onPress={() => void pick()} />
          </>
        }
      >
        <Block>
          <SectionHeader title="Neste aparelho" meta="Funcionam sem internet" />
          <ListGroup>
            {installed.map((t) => {
              const on = t.id === translation.id;
              return (
                <BibleRow
                  key={t.id}
                  lead={abbrBlock(t.abbr, true)}
                  title={t.name}
                  meta={on ? 'Em uso' : t.source === 'bundled' ? 'Vem no app' : t.source === 'imported' ? 'Importada' : 'Baixada'}
                  radio={{ checked: on }}
                  trailing={<Radio selected={on} />}
                  onPress={() => {
                    if (on) return;
                    setTranslation(t.id);
                    toast({ message: `Lendo agora em ${t.name}` });
                  }}
                />
              );
            })}
          </ListGroup>
        </Block>

        {sample.length > 0 && (
          <Block>
            <SectionHeader title="Como fica" meta={`${getBook(where.book)!.name} ${where.chapter}`} />
            <Card>
              <Text variant="scriptureCard">{sample.map((v, i) => `${i + 1} ${v}`).join(' ')}</Text>
            </Card>
          </Block>
        )}

        {credits.length > 0 && (
          <Text variant="note" tone="tertiary" style={s.credit}>
            {credits.join(' · ')} Créditos de cada tradução ficam no rodapé do leitor.
          </Text>
        )}
      </Columns>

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
    </BibleScaffold>
  );
}

const useStyles = makeStyles((t) => ({
  form: { gap: t.space[4] },
  abbr: { width: t.size.moduleIcon, height: t.size.moduleIcon, borderRadius: t.radius.icon, alignItems: 'center', justifyContent: 'center' },
  progress: { flexDirection: 'row', alignItems: 'center', gap: t.space[2], marginTop: t.space[1] },
  grow: { flex: 1 },
  credit: { paddingHorizontal: t.space[1] },
}));
