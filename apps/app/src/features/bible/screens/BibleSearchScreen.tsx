// Tela "Buscar" fiel ao protótipo Main.dc.html: campo de busca 48 px r16 preso na faixa do cabeçalho; sem consulta,
// buscas recentes (com Limpar) e convite tonal do Glife; com consulta, chips Tudo/Antigo/Novo + contagem, atalho
// "Perguntar ao Glife…", atalho de referência e lista de versículos com destaque em amarelo suave.
import { formatRef, getBook, hitSegments, parseBibleRef, toOsis, type IndexedVerse, type SearchScope } from '@glife/domain/bible';
import { router, type Href } from 'expo-router';
import { ArrowRight, BookOpen, ChevronRight, History } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';

import {
  BackHeader,
  Card,
  Chip,
  EmptyState,
  Icon,
  ListGroup,
  Mascot,
  Reveal,
  Screen,
  SearchField,
  SectionHeader,
  Spinner,
  Text,
  makeStyles,
  usePress,
  useTheme,
} from '@/shared/ui';

import { BibleAiSheet } from '../components/BibleAiSheet';
import { bibleHref } from '../components/navigation';
import { useBibleText } from '../hooks/BibleData';

const DEBOUNCE_MS = 180;
const INITIAL_RESULTS = 60;
const SCOPES: { key: SearchScope; label: string }[] = [
  { key: 'all', label: 'Tudo' },
  { key: 'AT', label: 'Antigo' },
  { key: 'NT', label: 'Novo' },
];

export function BibleSearchScreen() {
  const s = useStyles();
  const t = useTheme();
  const { translation, textIndex, recentSearches } = useBibleText();
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [scope, setScope] = useState<SearchScope>('all');
  const [search, setSearch] = useState<{ key: string; index: IndexedVerse[] | null; progress: number; error: boolean }>({
    key: '',
    index: null,
    progress: 0,
    error: false,
  });
  const [retry, setRetry] = useState(0);
  const [recent, setRecent] = useState<string[]>([]);
  const [shownLimit, setShownLimit] = useState(INITIAL_RESULTS);
  const [glifePrompt, setGlifePrompt] = useState<string | null>(null);

  useEffect(() => void recentSearches.list().then(setRecent), [recentSearches]);
  useEffect(() => {
    const id = setTimeout(() => {
      setDebounced(query.trim());
      setShownLimit(INITIAL_RESULTS);
    }, DEBOUNCE_MS);
    return () => clearTimeout(id);
  }, [query]);

  const ref = debounced ? parseBibleRef(debounced) : null;
  const needsIndex = debounced.length >= 2 && !ref;
  const key = `${translation.id}/${scope}/${debounced}/${retry}`;
  const current = search.key === key ? search : { index: null, progress: 0, error: false };
  const results = useMemo(() => current.index ?? [], [current.index]);

  useEffect(() => {
    if (!needsIndex) return;
    let active = true;
    const controller = new AbortController();
    void textIndex
      .search(
        translation.id,
        debounced,
        scope,
        (done, total) => active && setSearch({ key, index: null, progress: done / total, error: false }),
        controller.signal,
      )
      .then(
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

  const clearRecent = () => {
    setRecent([]);
    void recentSearches.clear();
  };

  const countLabel =
    debounced.length < 2 || !current.index
      ? ''
      : `${results.length} ${results.length === 1 ? 'versículo' : 'versículos'}`;

  return (
    <Screen
      header={<BackHeader title="Buscar" backLabel="Bíblia" fallback="/biblia" />}
      toolbar={
        <SearchField
          shape="field"
          clearable
          value={query}
          onChangeText={setQuery}
          placeholder="Palavra, frase ou referência"
          autoFocus
          onSubmit={() => void recentSearches.add(query).then(() => recentSearches.list().then(setRecent))}
        />
      }
    >
      {!debounced ? (
        <Reveal duration={t.motion.expand}>
          {recent.length > 0 && (
            <View key="recent" style={s.section}>
              <SectionHeader title="Buscas recentes" actionLabel="Limpar" onAction={clearRecent} />
              <ListGroup>
                {recent.map((q) => (
                  <RecentRow key={q} query={q} onPress={() => setQuery(q)} />
                ))}
              </ListGroup>
            </View>
          )}
          <GlifeBanner
            key="glife-empty"
            large
            title="Não lembra a palavra exata?"
            subtitle="Descreva a ideia e o Glife acha o versículo."
            onPress={() => setGlifePrompt('')}
          />
        </Reveal>
      ) : (
        <View style={s.resultsBlock}>
          <View style={s.scopeRow}>
            <View style={s.scopeChips}>
              {SCOPES.map((o) => (
                <Chip key={o.key} label={o.label} selected={scope === o.key} onPress={() => setScope(o.key)} />
              ))}
            </View>
            {!!countLabel && (
              <Text variant="caption" tone="tertiary" numeric>
                {countLabel}
              </Text>
            )}
          </View>

          <GlifeBanner
            title={`Perguntar ao Glife: o que a Bíblia diz sobre “${debounced}”?`}
            onPress={() => setGlifePrompt(`O que a Bíblia diz sobre ${debounced}?`)}
          />

          {ref && <RefShortcut label={formatRef(ref, 'name')} onPress={() => openVerse(toOsis(ref))} />}

          {ref ? null : debounced.length < 2 ? null : current.error ? (
            <EmptyState
              compact
              message="Não deu para preparar a busca. Tente novamente."
              actionLabel="Tentar novamente"
              onAction={() => setRetry((n) => n + 1)}
            />
          ) : !current.index ? (
            <View style={s.loading}>
              <Spinner />
              <Text variant="caption" tone="tertiary">
                Preparando a busca… {Math.round(current.progress * 100)}%
              </Text>
            </View>
          ) : results.length === 0 ? (
            <Card>
              <View style={s.noRes}>
                <Mascot size={t.size.moduleIconLarge} activity="thinking" eyes={t.colors.card} />
                <Text variant="emphasis" align="center">
                  Nada com essas palavras
                </Text>
                <Text variant="small" tone="tertiary" align="center">
                  Tente outra tradução ou peça ao Glife para procurar pelo sentido.
                </Text>
              </View>
            </Card>
          ) : (
            <ListGroup>
              {results.slice(0, shownLimit).map((r) => (
                <Hit key={r.ref} verse={r} abbr={translation.abbr} query={debounced} onPress={() => openVerse(r.ref)} />
              ))}
              {results.length > shownLimit && (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setShownLimit((n) => n + INITIAL_RESULTS)}
                  style={s.moreRow}
                >
                  <Text variant="chip" tone="accent">
                    Ver mais {results.length - shownLimit}
                  </Text>
                </Pressable>
              )}
            </ListGroup>
          )}
        </View>
      )}

      {glifePrompt !== null && <BibleAiSheet initialQuestion={glifePrompt} onClose={() => setGlifePrompt(null)} />}
    </Screen>
  );
}

function RecentRow({ query, onPress }: { query: string; onPress(): void }) {
  const s = useStyles();
  const t = useTheme();
  const press = usePress();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={query} onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut}>
      <Animated.View style={[s.recentRow, press.style]}>
        <View style={s.recentIcon}>
          <Icon icon={History} size={t.icon.blockSmall} color="textSecondary" />
        </View>
        <Text variant="item" numberOfLines={1} style={s.grow}>
          {query}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

function GlifeBanner({ title, subtitle, large = false, onPress }: { title: string; subtitle?: string; large?: boolean; onPress(): void }) {
  const s = useStyles();
  const t = useTheme();
  const press = usePress();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut}>
      <Animated.View style={[s.glifeBanner, large ? s.glifeBannerLg : s.glifeBannerSm, press.style]}>
        <Mascot size={large ? t.size.glifeMascotCard : t.size.glifeMascotInline} activity="peek" eyes={t.colors.tonal} />
        <View style={s.grow}>
          <Text variant={large ? 'item' : 'small'} tone="tonal" style={large ? s.glifeBold : s.glifeMedium}>
            {title}
          </Text>
          {!!subtitle && (
            <Text variant="caption" tone="tonal">
              {subtitle}
            </Text>
          )}
        </View>
        <Icon icon={ChevronRight} size={t.icon.small} color="tonalInk" />
      </Animated.View>
    </Pressable>
  );
}

function RefShortcut({ label, onPress }: { label: string; onPress(): void }) {
  const s = useStyles();
  const press = usePress();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Ir para ${label}`} onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut}>
      <Animated.View style={[s.ref, press.style]}>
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
      </Animated.View>
    </Pressable>
  );
}

function Hit({ verse, abbr, query, onPress }: { verse: IndexedVerse; abbr: string; query: string; onPress(): void }) {
  const s = useStyles();
  const t = useTheme();
  const press = usePress();
  const ref = `${getBook(verse.book)?.name ?? verse.book} ${verse.chapter}:${verse.verse}`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${ref}. ${verse.text}`}
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
    >
      <Animated.View style={[s.hit, press.style]}>
        <Text variant="small" tone="accent" numeric style={s.hitRef}>
          {ref} · {abbr}
        </Text>
        <Text variant="item" style={s.hitText}>
          {hitSegments(verse.text, query).map((p, i) =>
            p.hit ? (
              <Text key={i} variant="item" style={{ backgroundColor: t.colors.highlight.yellow }}>
                {p.text}
              </Text>
            ) : (
              p.text
            ),
          )}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  section: { gap: t.space[3] },
  resultsBlock: { gap: t.space[3] },
  scopeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.space[2] },
  scopeChips: { flexDirection: 'row', alignItems: 'center', gap: t.space[2], flexShrink: 1 },
  recentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[3],
    minHeight: t.size.navRow,
    paddingVertical: t.space[2.5],
  },
  recentIcon: {
    width: t.size.moduleIcon,
    height: t.size.moduleIcon,
    borderRadius: t.radius.icon,
    backgroundColor: t.colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  glifeBanner: {
    backgroundColor: t.colors.tonal,
    flexDirection: 'row',
    alignItems: 'center',
  },
  glifeBannerLg: { borderRadius: t.radius.card, padding: t.space[4], gap: t.space[3.5] },
  glifeBannerSm: { borderRadius: t.radius.tile, minHeight: t.size.navRow, paddingVertical: t.space[2], paddingLeft: t.space[2.5], paddingRight: t.space[3.5], gap: t.space[2.5] },
  glifeBold: { fontFamily: t.type.emphasis.font },
  glifeMedium: { fontFamily: t.type.item.font },
  loading: { flexDirection: 'row', alignItems: 'center', gap: t.space[2], minHeight: t.size.listRowSmall },
  noRes: { paddingVertical: t.space[4], alignItems: 'center', gap: t.space[2.5] },
  ref: { flexDirection: 'row', alignItems: 'center', gap: t.space[3.5], padding: t.space[4], borderRadius: t.radius.tile, backgroundColor: t.colors.inverse },
  refIcon: { width: t.size.moduleIcon, height: t.size.moduleIcon, borderRadius: t.radius.icon, alignItems: 'center', justifyContent: 'center', backgroundColor: t.colors.onInverseSoft },
  grow: { flex: 1, minWidth: t.space[0], gap: t.space[0.5] },
  hit: { paddingVertical: t.space[3.5], gap: t.space[1] },
  hitRef: { fontFamily: t.type.emphasis.font },
  hitText: { fontFamily: t.type.body.font },
  moreRow: { minHeight: t.size.listRowSmall, alignItems: 'center', justifyContent: 'center', paddingVertical: t.space[3] },
}));
