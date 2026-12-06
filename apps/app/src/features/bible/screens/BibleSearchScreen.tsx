// Busca na Bíblia (protótipo Bíblia, 06/12/2026): campo de 48 sob o cabeçalho; vazio mostra as buscas recentes e
// "Não lembra a palavra exata?" (o Glife acha pelo sentido). Com texto: Tudo · Antigo · Novo e a contagem,
// "Perguntar ao Glife…", e os versículos com a referência em cobalto e o trecho achado grifado. Sem acento também
// vale. Traduções online pesquisam na fonte; as demais usam o índice local. Referência vira atalho.
import { formatRef, getBook, hitSegments, parseBibleRef, toOsis, type IndexedVerse, type SearchScope } from '@glife/domain/bible';
import { router, type Href } from 'expo-router';
import { ArrowRight, BookOpen, ChevronRight, History } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { aiContext, type AiContext } from '@/shared/lib/aiPrompt';
import { askGlifeAi } from '@/shared/navigation/askGlifeAi';
import { Card, Chip, EmptyState, Icon, ListGroup, Mascot, SearchField, SectionHeader, Spinner, Text, makeStyles, usePress, useTheme } from '@/shared/ui';

import { BibleRow } from '../components/BibleRow';
import { BibleScaffold } from '../components/BibleScaffold';

import { bibleHref } from '../components/navigation';
import { useBibleText } from '../hooks/BibleData';

const DEBOUNCE_MS = 200;
const PAGE = 40;
const SCOPES: { key: SearchScope; label: string }[] = [
  { key: 'all', label: 'Tudo' },
  { key: 'AT', label: 'Antigo' },
  { key: 'NT', label: 'Novo' },
];
/** a conversa sobre a Bíblia toda (sem trecho anexado) */
const WHOLE_BIBLE: AiContext = { label: 'Bíblia toda', topic: 'bible', attachments: [] };

export function BibleSearchScreen() {
  const s = useStyles();
  const { translation, textIndex, recentSearches } = useBibleText();
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [scope, setScope] = useState<SearchScope>('all');
  const [search, setSearch] = useState<{ key: string; index: IndexedVerse[] | null; progress: number; error: boolean }>({ key: '', index: null, progress: 0, error: false });
  const [retry, setRetry] = useState(0);
  const [recent, setRecent] = useState<string[]>([]);
  const [limit, setLimit] = useState(PAGE);
  const t = useTheme();

  useEffect(() => void recentSearches.list().then(setRecent), [recentSearches]);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(query.trim()), DEBOUNCE_MS);
    return () => clearTimeout(id);
  }, [query]);
  const ref = debounced ? parseBibleRef(debounced) : null;
  const needsIndex = debounced.length > 0 && !ref;
  const key = `${translation.id}/${scope}/${debounced}/${retry}`;
  const current = search.key === key ? search : { index: null, progress: 0, error: false };
  const index = current.index;
  const results = useMemo(() => index ?? [], [index]);
  // Não indexar uma Bíblia inteira pela rede. Cada fonte escolhe entre busca online e índice local.
  useEffect(() => {
    if (!needsIndex) return;
    let active = true;
    const controller = new AbortController();
    void textIndex.search(translation.id, debounced, scope, (done, total) => active && setSearch({ key, index: null, progress: done / total, error: false }), controller.signal).then(
      (idx) => active && setSearch({ key, index: idx, progress: 1, error: false }),
      () => active && setSearch({ key, index: null, progress: 0, error: true }),
    );
    return () => {
      active = false;
      controller.abort();
    };
  }, [needsIndex, textIndex, translation.id, debounced, scope, key]);
  const openVerse = (osis: string) => {
    void recentSearches.add(query).then(() => recentSearches.list().then(setRecent));
    const href = bibleHref(osis);
    if (href) router.push(href as Href);
  };

  const remember = () => void recentSearches.add(query).then(() => recentSearches.list().then(setRecent));
  const clearRecent = () => void recentSearches.clear().then(() => setRecent([]));
  const askGlife = (text?: string) => {
    aiContext.set(WHOLE_BIBLE);
    if (text) askGlifeAi(text);
    else router.navigate('/ia');
  };
  const shown = results.slice(0, limit);

  return (
    <BibleScaffold
      title="Buscar"
      origin="Bíblia"
      still
      strip={<SearchField value={query} onChangeText={(v) => {
            setQuery(v);
            setLimit(PAGE);
          }} placeholder="Palavra, frase ou referência" autoFocus onSubmit={remember} />}
    >
      {!debounced ? (
        <>
          {recent.length > 0 && (
            <View style={s.section}>
              <SectionHeader title="Buscas recentes" actionLabel="Limpar" onAction={clearRecent} />
              <ListGroup>
                {recent.map((q) => (
                  <BibleRow key={q} leading={{ icon: History, bg: t.colors.bg, fg: t.colors.textSecondary }} title={q} onPress={() => setQuery(q)} />
                ))}
              </ListGroup>
            </View>
          )}
          <GlifeCard title="Não lembra a palavra exata?" text="Descreva a ideia e o Glife acha o versículo." onPress={() => askGlife()} />
          <Text variant="caption" tone="tertiary">
            A busca roda no aparelho, no texto da {translation.name}. Sem acento também vale: “aguas” acha “águas”.
          </Text>
        </>
      ) : (
        <View style={s.results}>
          <View style={s.scopes}>
            {SCOPES.map((o) => (
              <Chip key={o.key} label={o.label} size="sm" selected={scope === o.key} onPress={() => {
                setScope(o.key);
                setLimit(PAGE);
              }} />
            ))}
            <Text variant="caption" tone="tertiary" numeric style={s.count} numberOfLines={1}>
              {index && !ref ? `${results.length} ${results.length === 1 ? 'versículo' : 'versículos'}` : ''}
            </Text>
          </View>
          {ref && <RefShortcut label={formatRef(ref, 'name')} onPress={() => openVerse(toOsis(ref))} />}
          {!ref && <AskRow query={debounced} onPress={() => askGlife(`O que a Bíblia diz sobre ${debounced}?`)} />}
          {ref ? null : current.error ? (
            <EmptyState compact message="Não deu para preparar a busca. Tente novamente." actionLabel="Tentar novamente" onAction={() => setRetry((n) => n + 1)} />
          ) : !index ? (
            <View style={s.loading}>
              <Spinner />
              <Text variant="caption" tone="tertiary">
                Preparando a busca… {Math.round(current.progress * 100)}%
              </Text>
            </View>
          ) : results.length === 0 ? (
            <Card style={s.empty}>
              <Mascot size={t.size.mascot} activity="peek" eyes={t.colors.card} />
              <Text variant="emphasis" align="center">
                Nada com essas palavras
              </Text>
              <Text variant="small" tone="tertiary" align="center">
                Tente outra tradução ou peça ao Glife para procurar pelo sentido.
              </Text>
            </Card>
          ) : (
            <ListGroup>
              {shown.map((r) => (
                <Hit key={r.ref} verse={r} query={debounced} onPress={() => openVerse(r.ref)} />
              ))}
              {results.length > limit && <BibleRow title={`Ver mais ${Math.min(PAGE, results.length - limit)}`} meta={`${results.length - limit} ainda não mostrados`} onPress={() => setLimit((n) => n + PAGE)} />}
            </ListGroup>
          )}
        </View>
      )}
    </BibleScaffold>
  );
}

function GlifeCard({ title, text, onPress }: { title: string; text: string; onPress(): void }) {
  const s = useStyles();
  const t = useTheme();
  const press = usePress();
  return (
    <Pressable onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut} accessibilityRole="button" accessibilityLabel={`${title} ${text}`}>
      <Animated.View style={[s.glife, press.style]}>
        <Mascot size={t.size.glifeBlockMascot} color={t.colors.accent} eyes={t.colors.tonal} />
        <View style={s.grow}>
          <Text variant="amount" tone="tonal">
            {title}
          </Text>
          <Text variant="small" tone="tonal">
            {text}
          </Text>
        </View>
        <Icon icon={ChevronRight} size={t.icon.small} color="tonalInk" />
      </Animated.View>
    </Pressable>
  );
}

function AskRow({ query, onPress }: { query: string; onPress(): void }) {
  const s = useStyles();
  const t = useTheme();
  const press = usePress();
  const label = `Perguntar ao Glife: o que a Bíblia diz sobre “${query}”?`;
  return (
    <Pressable onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut} accessibilityRole="button" accessibilityLabel={label}>
      <Animated.View style={[s.ask, press.style]}>
        <Mascot size={t.size.iconButtonSmall - t.space[1]} color={t.colors.accent} eyes={t.colors.tonal} />
        <Text variant="item" tone="tonal" style={s.grow} numberOfLines={2}>
          {label}
        </Text>
        <Icon icon={ChevronRight} size={t.icon.small} color="tonalInk" />
      </Animated.View>
    </Pressable>
  );
}

function RefShortcut({ label, onPress }: { label: string; onPress(): void }) {
  const s = useStyles();
  return (
    <Pressable style={s.ref} onPress={onPress} accessibilityRole="button" accessibilityLabel={`Ir para ${label}`}>
      <View style={s.refIcon}>
        <Icon icon={BookOpen} color="inverseInk" />
      </View>
      <View style={s.grow}>
        <Text variant="caption" tone="inverseMuted">
          Ir para a referência
        </Text>
        <Text variant="emphasis" tone="inverse">
          {label}
        </Text>
      </View>
      <Icon icon={ArrowRight} color="inverseInk" />
    </Pressable>
  );
}

function Hit({ verse, query, onPress }: { verse: IndexedVerse; query: string; onPress(): void }) {
  const s = useStyles();
  const t = useTheme();
  const label = `${getBook(verse.book)?.name} ${verse.chapter}:${verse.verse}`;
  return (
    <Pressable style={({ pressed }) => [s.hit, pressed && s.pressed]} onPress={onPress} accessibilityRole="button" accessibilityLabel={`${label}. ${verse.text}`}>
      <Text variant="chip" numeric style={s.hitRef}>
        {label}
      </Text>
      <Text variant="item" style={s.hitText}>
        {hitSegments(verse.text, query).map((p, i) =>
          p.hit ? (
            <Text key={i} variant="item" style={[s.hitText, { backgroundColor: t.colors.highlight.yellow }]}>
              {p.text}
            </Text>
          ) : (
            p.text
          ),
        )}
      </Text>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  section: { gap: t.space[3] },
  results: { gap: t.space[3] },
  scopes: { flexDirection: 'row', alignItems: 'center', gap: t.space[2] },
  count: { flex: 1, textAlign: 'right' },
  loading: { flexDirection: 'row', alignItems: 'center', gap: t.space[2], minHeight: t.size.listRowSmall },
  ref: { flexDirection: 'row', alignItems: 'center', gap: t.space[3.5], padding: t.space[4], borderRadius: t.radius.tile, backgroundColor: t.colors.inverse },
  refIcon: { width: t.size.moduleIcon, height: t.size.moduleIcon, borderRadius: t.radius.icon, alignItems: 'center', justifyContent: 'center', backgroundColor: t.colors.onInverseSoft },
  grow: { flex: 1, minWidth: t.space[0], gap: t.space[0.5] },
  glife: { flexDirection: 'row', alignItems: 'center', gap: t.space[3.5], padding: t.space[4], borderRadius: t.radius.card, backgroundColor: t.colors.tonal },
  ask: { flexDirection: 'row', alignItems: 'center', gap: t.space[2.5], minHeight: t.size.listRow - t.space[2], paddingVertical: t.space[2], paddingLeft: t.space[2.5], paddingRight: t.space[3.5], borderRadius: t.radius.tile, backgroundColor: t.colors.tonal },
  empty: { alignItems: 'center', gap: t.space[2.5], paddingVertical: t.space[6] },
  hit: { paddingVertical: t.space[3.5], gap: t.space[1], minHeight: t.size.navRow },
  pressed: { opacity: t.opacity.pressed },
  hitRef: { fontFamily: t.type.amount.font, color: t.colors.accentInk },
  hitText: { lineHeight: t.type.body.lineHeight - t.space[0.5] },
}));
