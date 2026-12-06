// Marcações da Bíblia (protótipo Bíblia, 06/12/2026): faixa Tudo · Notas · Grifos · Sublinhados sob o cabeçalho e os
// registros por período (Hoje, Esta semana, o mês), cada grupo com a contagem. O texto original nunca muda: são
// camadas suas.
import { router, type Href } from 'expo-router';
import { Search } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { EmptyState, IconButton, ListGroup, SectionHeader, SegmentedControl, makeStyles } from '@/shared/ui';

import { BibleScaffold } from '../components/BibleScaffold';
import { openRecord } from '../components/openRecord';
import { groupRecords } from '../components/recordGroups';
import { RecordRow } from '../components/RecordRow';
import { useBibleRecords, type RecordFilter } from '../hooks/useBibleRecords';

export function BibleRecordsScreen() {
  const s = useStyles();
  const [filter, setFilter] = useState<RecordFilter>('all');
  const { records, loading } = useBibleRecords(filter);
  const groups = groupRecords(records);
  return (
    <BibleScaffold
      title="Marcações"
      origin="Bíblia"
      still
      actions={<IconButton icon={Search} label="Buscar na Bíblia" onPress={() => router.push('/biblia/busca' as Href)} />}
      strip={
        <SegmentedControl
          tonal
          shape="block"
          compact
          label="Tipo de registro"
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: 'Tudo' },
            { value: 'note', label: 'Notas' },
            { value: 'highlight', label: 'Grifos' },
            { value: 'underline', label: 'Sublinhados' },
          ]}
        />
      }
    >
      {!loading && records.length === 0 && (
        <EmptyState compact message={filter === 'all' ? 'Nada aqui ainda. No leitor, toque num versículo para grifar, sublinhar ou anotar.' : 'Nenhuma marcação deste tipo.'} />
      )}
      {groups.map((g) => (
        <View key={g.title} style={s.section}>
          <SectionHeader title={g.title} meta={`${g.items.length} ${g.items.length === 1 ? 'item' : 'itens'}`} />
          <ListGroup>
            {g.items.map((r) => (
              <RecordRow key={`${r.kind}.${r.id}`} record={r} onPress={() => openRecord(r)} />
            ))}
          </ListGroup>
        </View>
      ))}
    </BibleScaffold>
  );
}

const useStyles = makeStyles((t) => ({
  section: { gap: t.space[3] },
}));
