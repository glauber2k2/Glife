// Amostra do widget que muda sem piscar. O `WidgetPreview` do pacote troca a imagem de um `Image` comum, que apaga a
// anterior e faz a nova surgir aos poucos: a cada passo da opacidade o widget sumia e voltava. O `expo-image` segura o
// quadro atual até o próximo estar pronto e, sem `transition`, troca de uma vez.
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { AndroidWidget } from 'react-native-android-widget/src/AndroidWidget';
import { buildWidgetTree } from 'react-native-android-widget/src/api/build-widget-tree';

import { newestOnly } from '@/shared/lib/newestOnly';

interface Props {
  /** estável enquanto o desenho não muda: cada função nova redesenha */
  render: (size: { width: number; height: number }) => React.JSX.Element;
  width: number;
  height: number;
}

export function SteadyPreview({ render, width, height }: Props) {
  const [uri, setUri] = useState<string | null>(null);
  const [draw] = useState(() =>
    newestOnly(async (p: Props) => {
      try {
        const { base64Image } = await AndroidWidget.createPreview(buildWidgetTree(p.render({ width: p.width, height: p.height })), p.width, p.height);
        setUri(`data:image/png;base64,${base64Image}`);
      } catch (e) {
        console.warn('Amostra do widget não desenhada', e);
      }
    }),
  );

  useEffect(() => draw({ render, width, height }), [draw, render, width, height]);

  return <Image source={uri} style={{ width, height }} contentFit="fill" cachePolicy="none" accessible={false} />;
}
