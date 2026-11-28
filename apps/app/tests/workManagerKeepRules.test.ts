import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const { appendKeepRules, MARKER } = require('../plugins/withWorkManagerKeepRules.js') as {
  appendKeepRules: (contents: string) => string;
  MARKER: string;
};

describe('regras do R8 para o WorkManager', () => {
  it('mantém o construtor do banco do WorkManager (o app fechava ao abrir sem isso)', () => {
    const out = appendKeepRules('# regras do projeto\n');
    expect(out).toContain('# regras do projeto');
    expect(out).toContain('-keep class * extends androidx.room.RoomDatabase { <init>(); }');
    expect(out).toContain('-keep class androidx.work.impl.WorkDatabase_Impl { <init>(...); }');
  });

  it('não duplica as regras quando o prebuild roda de novo', () => {
    const twice = appendKeepRules(appendKeepRules('x\n'));
    expect(twice.split(MARKER)).toHaveLength(2);
  });
});
