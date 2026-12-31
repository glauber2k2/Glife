// Configurações de um widget, abertas ao segurar o widget na tela inicial: a opacidade do fundo, com amostra real sobre
// uma paisagem. Só grava em "Salvar".
import { useCallback, useEffect, useState } from 'react';
import { View, useColorScheme, type LayoutChangeEvent } from 'react-native';
import type { WidgetConfigurationScreenProps } from 'react-native-android-widget';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SvgXml } from 'react-native-svg';

import { Alert, Button, Slider, Text, makeStyles, useTheme } from '@/shared/ui';
import { moduleColors } from '@/shared/ui/theme/moduleColors';
import { moduleHue } from '@/shared/ui/theme/tokens';

import { landscape } from '../draw/art';
import type { WidgetName } from '../names';
import { SOLID, type WidgetState } from '../store';
import { SteadyPreview } from './SteadyPreview';

const STEP = 5;

export interface SettingsPorts {
  read: () => Promise<WidgetState>;
  save: (widgetId: number, percent: number) => Promise<void>;
  draw: (name: WidgetName, size: { width: number; height: number; widgetId: number }, state: WidgetState) => { light: React.JSX.Element; dark: React.JSX.Element };
}

export function WidgetSettings({ widgetInfo, renderWidget, setResult, read, save, draw }: WidgetConfigurationScreenProps & SettingsPorts) {
  const s = useStyles();
  const insets = useSafeAreaInsets();
  const t = useTheme();
  // O widget segue o tema do aparelho, mesmo quando o app usa outro.
  const system = useColorScheme() === 'dark' ? 'dark' : 'light';
  const { widgetId, width, height } = widgetInfo;
  const name = widgetInfo.widgetName as WidgetName;
  const [state, setState] = useState<WidgetState | null>(null);
  const [percent, setPercent] = useState<number>(SOLID);
  const [room, setRoom] = useState(0);
  const [error, setError] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    read().then(
      (next) => {
        if (!active) return;
        setPercent(next.opacity[widgetId] ?? SOLID);
        setState(next);
      },
      () => active && setError(true),
    );
    return () => {
      active = false;
    };
  }, [read, widgetId]);

  const withPercent = useCallback((base: WidgetState): WidgetState => ({ ...base, opacity: { ...base.opacity, [widgetId]: percent } }), [widgetId, percent]);
  const preview = useCallback((size: { width: number; height: number }) => draw(name, { ...size, widgetId }, withPercent(state!))[system], [draw, name, widgetId, withPercent, state, system]);

  async function confirm() {
    if (!state || saving) return;
    setSaving(true);
    try {
      await save(widgetId, percent);
      renderWidget(draw(name, widgetInfo, withPercent(state)));
      setResult('ok');
    } catch {
      setError(true);
      setSaving(false);
    }
  }

  const scale = room ? Math.min(1, (room - t.space[8]) / Math.max(1, width)) : 1;
  const g = moduleColors(moduleHue.gallery, system);
  const n = moduleColors(moduleHue.notes, system);
  const xml = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 178 178" preserveAspectRatio="xMidYMid slice">${landscape(g, n.soft, g.strong)}</svg>`;

  return (
    <View style={[s.root, { paddingTop: insets.top + t.space[4], paddingBottom: insets.bottom + t.space[4] }]}>
      <View style={s.head}>
        <Text variant="heading" accessibilityRole="header">
          Fundo do widget
        </Text>
        <Text tone="secondary">Deixe o fundo mais transparente para ver o papel de parede. O texto ganha contraste sozinho.</Text>
      </View>
      <View style={s.stage} onLayout={(e: LayoutChangeEvent) => setRoom(e.nativeEvent.layout.width)} accessible accessibilityLabel="Amostra do widget">
        <View style={s.backdrop}>
          <SvgXml xml={xml} width="100%" height="100%" />
        </View>
        {state && room > 0 && <SteadyPreview render={preview} width={Math.round(width * scale)} height={Math.round(height * scale)} />}
      </View>
      {error && <Alert tone="danger">O armazenamento do aparelho não respondeu. Tente de novo.</Alert>}
      <View style={s.control}>
        <View style={s.row}>
          <Text style={s.grow}>Opacidade do fundo</Text>
          <Text tone="secondary">{`${percent}%`}</Text>
        </View>
        <Slider label="Opacidade do fundo" value={percent} min={0} max={SOLID} step={STEP} valueText={`${percent} por cento`} onChange={setPercent} />
      </View>
      <View style={s.row}>
        <Button label="Cancelar" variant="neutral" grow disabled={saving} onPress={() => setResult('cancel')} />
        <Button label="Salvar" grow loading={saving} disabled={!state} onPress={() => void confirm()} />
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1, backgroundColor: t.colors.bg, paddingHorizontal: t.space[5], gap: t.space[5] },
  head: { gap: t.space[1] },
  stage: { flex: 1, borderRadius: t.radius.card, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  backdrop: { position: 'absolute', top: t.space[0], left: t.space[0], right: t.space[0], bottom: t.space[0] },
  control: { backgroundColor: t.colors.card, borderRadius: t.radius.card, padding: t.space[4], gap: t.space[1] },
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space[3] },
  grow: { flex: 1 },
}));
