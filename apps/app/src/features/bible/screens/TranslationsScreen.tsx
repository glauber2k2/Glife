// Tela "Traduções" fiel ao protótipo Main.dc.html: cabeçalho de detalhe (Traduções · Bíblia + … com Importar e
// Remover tradução), seção "Neste aparelho · Funcionam sem internet" como grupo de rádio com sigla em DM Mono no
// tom da Bíblia, seção "Baixar · Precisa de internet" com barra de progresso ao vivo e pausa/continuar, e créditos.
import { getBook, parseTranslationFiles, type ImportedFile, type Translation } from '@glife/domain/bible';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { Download, Pause, Play, Trash2, Upload } from 'lucide-react-native';
import { useState, useSyncExternalStore } from 'react';
import { Platform, Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { errorText } from '@/shared/lib/errorText';
import {
  Alert,
  BackHeader,
  Button,
  Dialog,
  IconButton,
  Input,
  ListGroup,
  NavRow,
  OverflowMenu,
  Radio,
  Reveal,
  Screen,
  SectionHeader,
  Sheet,
  Text,
  makeStyles,
  moduleColors,
  moduleHue,
  usePress,
  useTheme,
  useToast,
  type OverflowMenuItem,
} from '@/shared/ui';

import { DOWNLOAD_CHAPTERS } from '../data/offlineDownloads';
import { DOWNLOADABLE_TRANSLATIONS } from '../data/translationCatalog';
import { useBibleText } from '../hooks/BibleData';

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
  const t = useTheme();
  const toast = useToast();
  const { translations, translation, setTranslation, imported, downloadController, textIndex, chapterCache, bundledAbbrs, refreshTranslations } =
    useBibleText();
  const { ready, saved, transfer, error } = useSyncExternalStore(
    downloadController.subscribe,
    downloadController.getSnapshot,
    downloadController.getSnapshot,
  );
  const [files, setFiles] = useState<ImportedFile[] | null>(null);
  const [abbr, setAbbr] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [manageRemove, setManageRemove] = useState(false);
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

  const confirmImport = async () => {
    if (!files) return;
    setBusy(true);
    try {
      const data = parseTranslationFiles(files, { abbr, name });
      const tr = await imported.importTranslation(data, bundledAbbrs);
      refreshTranslations();
      setTranslation(tr.id);
      setFiles(null);
      setAbbr('');
      setName('');
      toast({ message: `${tr.name} importada · ${data.books.length} ${data.books.length === 1 ? 'livro' : 'livros'}` });
    } catch (e) {
      toast({ message: `Não deu para importar: ${errorText(e)}` });
    } finally {
      setBusy(false);
    }
  };

  const confirmRemove = async () => {
    if (!removing) return;
    const tr = removing;
    setRemoving(null);
    setBusy(true);
    try {
      await imported.removeTranslation(tr.id);
      await downloadController.refreshSaved();
      textIndex.drop(tr.id);
      chapterCache.drop(tr.id);
      refreshTranslations();
      toast({ message: `${tr.name} removida deste aparelho` });
    } catch (e) {
      toast({ message: `Não deu para remover: ${errorText(e)}` });
    } finally {
      setBusy(false);
    }
  };

  const removable = translations.filter((tr) => tr.source === 'imported' || tr.source === 'downloaded');
  const available = DOWNLOADABLE_TRANSLATIONS.filter((dl) => !translations.some((installed) => installed.abbr === dl.abbr));
  const bibleColors = moduleColors(moduleHue.bible, t.scheme);

  const menuItems: OverflowMenuItem[] = [
    { label: 'Importar tradução', icon: Upload, onPress: () => void pick() },
    ...(removable.length > 0
      ? [{ label: 'Remover tradução', icon: Trash2, destructive: true, separated: true, onPress: () => setManageRemove(true) }]
      : []),
  ];

  return (
    <Screen
      header={
        <BackHeader
          title="Traduções"
          backLabel="Bíblia"
          fallback="/biblia"
          right={<OverflowMenu items={menuItems} />}
        />
      }
    >
      <Reveal duration={t.motion.expand}>
        <View key="installed" style={s.section}>
          <SectionHeader title="Neste aparelho" meta="Funcionam sem internet" />
          <View accessibilityRole="radiogroup" accessibilityLabel="Tradução em uso">
            <ListGroup>
              {translations.map((tr) => {
                const selected = tr.id === translation.id;
                const meta = selected
                  ? 'Em uso'
                  : tr.source === 'bundled'
                    ? 'Vem no app'
                    : tr.source === 'downloaded'
                      ? 'Baixada · leitura e busca offline'
                      : 'Importada · só neste aparelho';
                return (
                  <InstalledRow
                    key={tr.id}
                    abbr={tr.abbr}
                    name={tr.name}
                    meta={meta}
                    selected={selected}
                    badgeBg={bibleColors.soft}
                    badgeFg={bibleColors.strong}
                    onPress={() => {
                      setTranslation(tr.id);
                      toast({ message: `Lendo agora em ${tr.name}` });
                    }}
                  />
                );
              })}
            </ListGroup>
          </View>
        </View>

        {available.length > 0 && (
          <View key="download" style={s.section}>
            <SectionHeader title="Baixar" meta="Precisa de internet" />
            {error && <Alert tone="info">{error.message} O progresso foi salvo. Toque em continuar para tentar novamente.</Alert>}
            <ListGroup>
              {available.map((dl) => {
                const isTransfer = transfer?.id === dl.id;
                const doneCount = isTransfer ? transfer.done : (saved[dl.id] ?? 0);
                const totalCount = isTransfer ? transfer.total : DOWNLOAD_CHAPTERS;
                const pct = Math.min(100, Math.round((doneCount / Math.max(1, totalCount)) * 100));
                const meta = saved[dl.id]
                  ? `${saved[dl.id]}/${DOWNLOAD_CHAPTERS} capítulos salvos`
                  : '66 livros · leitura e busca offline';
                return (
                  <View key={dl.id} style={s.row}>
                    <View style={[s.abbrBox, s.abbrBoxIdle]}>
                      <Text variant="micro" numberOfLines={1} style={s.abbrIdle}>
                        {dl.abbr}
                      </Text>
                    </View>
                    <View style={s.grow}>
                      <Text variant="item" numberOfLines={1}>
                        {dl.name}
                      </Text>
                      {isTransfer ? (
                        <View style={s.progressWrap}>
                          <View style={s.progressRow}>
                            <View style={s.track}>
                              <View style={[s.fill, { width: `${pct}%` }]} />
                            </View>
                            <Text variant="micro" tone="tertiary" numeric>
                              {pct}%
                            </Text>
                          </View>
                          <Text variant="micro" tone="tertiary" numberOfLines={1}>
                            {transfer.pausing ? 'Pausando…' : getBook(transfer.book)?.name ?? 'Preparando…'}
                          </Text>
                        </View>
                      ) : (
                        <Text variant="caption" tone="tertiary" numberOfLines={1}>
                          {meta}
                        </Text>
                      )}
                    </View>
                    {isTransfer ? (
                      <IconButton
                        icon={Pause}
                        label={transfer.pausing ? `Pausando ${dl.abbr}` : `Pausar ${dl.abbr}`}
                        size={t.size.buttonMedium}
                        variant="tonal"
                        disabled={transfer.pausing}
                        onPress={() => {
                          void downloadController.pause();
                          toast({ message: 'Download pausado · continua de onde parou' });
                        }}
                      />
                    ) : (
                      <IconButton
                        icon={saved[dl.id] ? Play : Download}
                        label={`${saved[dl.id] ? 'Continuar' : 'Baixar'} ${dl.abbr}`}
                        size={t.size.buttonMedium}
                        variant="tonal"
                        disabled={!ready || !!transfer || busy}
                        onPress={() => void downloadController.start(dl.id)}
                      />
                    )}
                  </View>
                );
              })}
            </ListGroup>
          </View>
        )}

        <Text key="credit" variant="headerCaption" tone="tertiary" style={s.credit}>
          {translation.credit
            ? `${translation.credit}. Créditos de cada tradução ficam no rodapé do leitor.`
            : 'Créditos de cada tradução ficam no rodapé do leitor.'}
        </Text>
      </Reveal>

      <Sheet
        visible={files !== null}
        onClose={() => !busy && setFiles(null)}
        title="Importar tradução"
        subtitle={files ? `${files.length} ${files.length === 1 ? 'arquivo' : 'arquivos'}` : undefined}
      >
        <View style={s.form}>
          <Alert tone="info">
            Fica só neste aparelho, nunca sobe ao servidor. Formatos aceitos: USFM (um livro por arquivo) ou JSON do importador.
          </Alert>
          <Input label="Sigla" placeholder="NVI" value={abbr} onChangeText={setAbbr} autoCapitalize="characters" autoCorrect={false} maxLength={8} />
          <Input label="Nome" placeholder="Nova Versão Internacional" value={name} onChangeText={setName} maxLength={60} />
          <Button label={busy ? 'Importando…' : 'Importar'} disabled={busy || !abbr.trim() || !name.trim()} onPress={() => void confirmImport()} />
        </View>
      </Sheet>

      <Sheet visible={manageRemove} onClose={() => setManageRemove(false)} title="Remover tradução" subtitle="O texto sai só deste aparelho.">
        <ListGroup>
          {removable.map((tr) => (
            <NavRow
              key={tr.id}
              icon={Trash2}
              module="bible"
              label={`${tr.name} · ${tr.abbr}`}
              meta={tr.source === 'downloaded' ? 'Baixada' : 'Importada'}
              onPress={() => {
                setManageRemove(false);
                setRemoving(tr);
              }}
            />
          ))}
        </ListGroup>
      </Sheet>

      <Dialog
        visible={removing !== null}
        onClose={() => setRemoving(null)}
        title={`Remover ${removing?.name ?? ''}?`}
        message="O texto sai deste aparelho. Suas marcações e notas continuam (são presas à referência)."
        actions={
          <>
            <Button label="Cancelar" variant="neutral" grow onPress={() => setRemoving(null)} />
            <Button label="Remover" variant="danger" grow onPress={() => void confirmRemove()} />
          </>
        }
      />
    </Screen>
  );
}

function InstalledRow({
  abbr,
  name,
  meta,
  selected,
  badgeBg,
  badgeFg,
  onPress,
}: {
  abbr: string;
  name: string;
  meta: string;
  selected: boolean;
  badgeBg: string;
  badgeFg: string;
  onPress(): void;
}) {
  const s = useStyles();
  const press = usePress();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={`${name} (${abbr}). ${meta}`}
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
    >
      <Animated.View style={[s.row, press.style]}>
        <View style={[s.abbrBox, { backgroundColor: badgeBg }]}>
          <Text variant="micro" numberOfLines={1} style={[s.abbrText, { color: badgeFg }]}>
            {abbr}
          </Text>
        </View>
        <View style={s.grow}>
          <Text variant="item" numberOfLines={1}>
            {name}
          </Text>
          <Text variant="caption" tone="tertiary" numberOfLines={1}>
            {meta}
          </Text>
        </View>
        <Radio selected={selected} />
      </Animated.View>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  section: { gap: t.space[3] },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[3],
    minHeight: t.size.listRow,
    paddingVertical: t.space[3],
  },
  abbrBox: {
    width: t.size.moduleIcon,
    height: t.size.moduleIcon,
    borderRadius: t.radius.icon,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: t.space[0.5],
  },
  abbrBoxIdle: { backgroundColor: t.colors.bg },
  abbrText: { fontSize: t.type.micro.fontSize - t.hairline },
  abbrIdle: { fontSize: t.type.micro.fontSize - t.hairline, color: t.colors.textSecondary },
  grow: { flex: 1, minWidth: t.space[0], gap: t.space[0.5] },
  progressWrap: { gap: t.space[0.5], marginTop: t.space[1] },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: t.space[2] },
  track: { flex: 1, height: t.size.trackThin, borderRadius: t.radius.full, backgroundColor: t.colors.track, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: t.radius.full, backgroundColor: t.colors.accent },
  credit: { paddingHorizontal: t.space[1] },
  form: { gap: t.space[4] },
}));
