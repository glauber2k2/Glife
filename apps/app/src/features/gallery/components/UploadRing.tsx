import Svg, { Circle } from 'react-native-svg';

import { useTheme } from '@/shared/ui';

/** Anel branco de envio, sobre a foto. */
export function UploadRing({ value }: { value: number }) {
  const t = useTheme();
  const size = t.size.photoRing;
  const stroke = t.size.photoRingStroke;
  const r = (size - stroke) / 2;
  const around = 2 * Math.PI * r;
  const circle = { cx: size / 2, cy: size / 2, r, strokeWidth: stroke, fill: 'none' };
  return (
    <Svg width={size} height={size}>
      <Circle {...circle} stroke={t.colors.onPhotoTrack} />
      <Circle {...circle} stroke={t.colors.onPhoto} strokeLinecap="round" strokeDasharray={`${around} ${around}`} strokeDashoffset={around * (1 - value)} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
    </Svg>
  );
}
