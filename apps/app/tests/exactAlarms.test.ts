import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

type Permission = { $: Record<string, string> };
type Manifest = { manifest: { 'uses-permission'?: Permission[] } };

const require = createRequire(import.meta.url);
const { addExactAlarmPermissions } = require('../plugins/withExactAlarms.js') as {
  addExactAlarmPermissions: (m: Manifest) => Manifest;
};

const perms = (m: Manifest) => m.manifest['uses-permission'] ?? [];
const find = (m: Manifest, name: string) => perms(m).filter((p) => p.$['android:name'] === name);

describe('alarmes exatos dos avisos (Android)', () => {
  // Sem essas permissões, o expo-notifications usa alarme inexato no Android 12+ e o Doze segura o aviso
  // até o aparelho acordar ou o app abrir.
  it('declara USE_EXACT_ALARM (Android 13+) e SCHEDULE_EXACT_ALARM só até o Android 12', () => {
    const out = addExactAlarmPermissions({ manifest: { 'uses-permission': [{ $: { 'android:name': 'android.permission.INTERNET' } }] } });
    expect(find(out, 'android.permission.INTERNET')).toHaveLength(1);
    expect(find(out, 'android.permission.USE_EXACT_ALARM')).toEqual([{ $: { 'android:name': 'android.permission.USE_EXACT_ALARM' } }]);
    expect(find(out, 'android.permission.SCHEDULE_EXACT_ALARM')).toEqual([
      { $: { 'android:name': 'android.permission.SCHEDULE_EXACT_ALARM', 'android:maxSdkVersion': '32' } },
    ]);
  });

  it('não duplica quando o prebuild roda de novo', () => {
    const twice = addExactAlarmPermissions(addExactAlarmPermissions({ manifest: {} }));
    expect(find(twice, 'android.permission.USE_EXACT_ALARM')).toHaveLength(1);
    expect(find(twice, 'android.permission.SCHEDULE_EXACT_ALARM')).toHaveLength(1);
  });
});
