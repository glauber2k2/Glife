// Regras do R8 para o WorkManager (trazido pelo expo-background-task).
// O WorkManager cria o banco interno (Room) por reflexão, pelo construtor sem argumentos de WorkDatabase_Impl.
// Com a minificação do release ligada, o R8 apagava esse construtor e o app fechava ao abrir
// (NoSuchMethodException: androidx.work.impl.WorkDatabase_Impl.<init>). A pasta android/ é gerada pelo prebuild,
// então a regra entra aqui, a cada geração, e não à mão no proguard-rules.pro.
const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('expo/config-plugins');

const MARKER = '# glife: WorkManager/Room (expo-background-task)';
const RULES = [
  MARKER,
  '-keep class * extends androidx.room.RoomDatabase { <init>(); }',
  '-keep class androidx.work.impl.WorkDatabase_Impl { <init>(...); }',
  '',
].join('\n');

/** Acrescenta as regras uma única vez (prebuild repetido não duplica). */
function appendKeepRules(contents) {
  if (contents.includes(MARKER)) return contents;
  return `${contents.trimEnd()}\n\n${RULES}`;
}

const withWorkManagerKeepRules = (config) =>
  withDangerousMod(config, [
    'android',
    async (cfg) => {
      const file = path.join(cfg.modRequest.platformProjectRoot, 'app', 'proguard-rules.pro');
      const current = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
      fs.writeFileSync(file, appendKeepRules(current));
      return cfg;
    },
  ]);

module.exports = withWorkManagerKeepRules;
module.exports.appendKeepRules = appendKeepRules;
module.exports.MARKER = MARKER;
