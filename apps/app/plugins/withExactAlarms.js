// Alarmes exatos para os avisos locais (lembretes, refeições, planos de leitura).
// Sem permissão de alarme exato, o expo-notifications agenda com `setAndAllowWhileIdle` no Android 12+: com a tela
// desligada (Doze) o sistema segura o aviso até uma janela de manutenção, e ele chega atrasado ou só ao abrir o app.
// - USE_EXACT_ALARM (Android 13+): concedida na instalação, própria de apps de agenda/lembretes.
// - SCHEDULE_EXACT_ALARM só até o Android 12 (API 31/32), onde vem concedida e USE_EXACT_ALARM não existe.
// O `app.json` não aceita `maxSdkVersion` em permissões, por isso o plugin.
const { withAndroidManifest } = require('expo/config-plugins');

const PERMISSIONS = [
  { 'android:name': 'android.permission.USE_EXACT_ALARM' },
  { 'android:name': 'android.permission.SCHEDULE_EXACT_ALARM', 'android:maxSdkVersion': '32' },
];

/** Acrescenta as permissões ao manifesto (formato do xml2js) uma única vez. */
function addExactAlarmPermissions(androidManifest) {
  const current = androidManifest.manifest['uses-permission'] ?? [];
  const names = new Set(current.map((p) => p.$['android:name']));
  const missing = PERMISSIONS.filter((p) => !names.has(p['android:name'])).map((p) => ({ $: { ...p } }));
  androidManifest.manifest['uses-permission'] = [...current, ...missing];
  return androidManifest;
}

const withExactAlarms = (config) =>
  withAndroidManifest(config, (cfg) => {
    cfg.modResults = addExactAlarmPermissions(cfg.modResults);
    return cfg;
  });

module.exports = withExactAlarms;
module.exports.addExactAlarmPermissions = addExactAlarmPermissions;
