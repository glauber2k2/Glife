// Tela "Marcações" fiel ao protótipo Main.dc.html: cabeçalho de detalhe (Marcações · Bíblia + lupa), faixa de
// segmentos Tudo / Notas / Grifos / Sublinhados, e grupos por período com contagem de itens.
import { router, type Href } from 'expo-router';
import { Search } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { BackHeader, EmptyState, IconButton, ListGroup, Reveal, Screen, SectionHeader, SegmentedControl, makeStyles, useTheme } from '@/shared/ui';

import { openRecord } from '../components/openRecord';
import { RECORD_BUCKETS, recordBucket } from '../components/recordGroups';
import { RecordRow } from '../components/RecordRow';
import { useBibleRecords, type RecordFilter as Filter } from '../hooks/useBibleRecords';

const FILTER_OPTIONS = [
  { value: 'all', label: 'Tudo' },
  { value: 'note', label: 'Notas' },
  { value: 'highlight', label: 'Grifos' },
  { value: 'underline', label: 'Sublinhados' },
] as const;

export function BibleRecordsScreen() {
  const s = useStyles();
  const t = useTheme();
  const [filter, setFilter] = useState<Filter>('all');
  const { records, loading } = useBibleRecords(filter);
  const now = new Date();
  const groups = RECORD_BUCKETS.map((bucket) => ({
    bucket,
    list: records.filter((r) => recordBucket(r.at, now) === bucket),
  })).filter((g) => g.list.length > 0);

  return (
    <Screen
      header={
        <BackHeader
          title="Marcações"
          backLabel="Bíblia"
          fallback="/biblia"
          right={<IconButton icon={Search} label="Buscar na Bíblia" onPress={() => router.push('/biblia/busca' as Href)} />}
        />
      }
      toolbar={
        <SegmentedControl
          shape="toolbar"
          label="Tipo de registro"
          value={filter}
          onChange={setFilter}
          options={FILTER_OPTIONS}
        />
      }
    >
      {!loading && groups.length === 0 ? (
        <EmptyState
          compact
          message={
            filter === 'all'
              ? 'Nada aqui ainda. No leitor, toque num versículo para grifar, sublinhar ou anotar.'
              : 'Nenhuma marcação deste tipo.'
          }
        />
      ) : (
        <Reveal duration={t.motion.expand}>
          {groups.map(({ bucket, list }) => (
            <View key={bucket} style={s.section}>
              <SectionHeader title={bucket} meta={`${list.length} ${list.length === 1 ? 'item' : 'itens'}`} />
              <ListGroup>
                {list.map((r) => (
                  <RecordRow key={`${r.kind}.${r.id}`} record={r} onPress={() => openRecord(r)} />
                ))}
              </ListGroup>
            </View>
          ))}
        </Reveal>
      )}
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  section: { gap: t.space[3] },
}));
