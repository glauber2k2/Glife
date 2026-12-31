// Janela de escrita dos widgets: uma atividade transparente sobre a tela inicial, fora da tarefa do app (a afinidade
// vazia impede que o Glife apareça por trás e que ela fique nos recentes). Só o próprio app a abre (`exported=false`);
// o endereço e o componente são os de `src/shared/widgets/clicks.ts` e `widgets.native.tsx` (há teste).
const fs = require('node:fs');
const path = require('node:path');
const { AndroidConfig, withAndroidManifest, withAndroidStyles, withDangerousMod } = require('expo/config-plugins');

const SCHEME = 'glife-rapido';
const COMPONENT = 'GlifeQuickWindow';
const NAME = '.QuickWindowActivity';
const THEME = 'Theme.Glife.QuickWindow';

const activity = {
  $: {
    'android:name': NAME,
    'android:exported': 'false',
    'android:theme': `@style/${THEME}`,
    'android:taskAffinity': '',
    'android:excludeFromRecents': 'true',
    // Sair com o botão Início a encerra; senão a próxima janela se empilharia sobre ela.
    'android:noHistory': 'true',
    'android:windowSoftInputMode': 'adjustResize',
    'android:configChanges': 'keyboard|keyboardHidden|orientation|screenSize|screenLayout|uiMode|smallestScreenSize',
  },
  'intent-filter': [
    {
      action: [{ $: { 'android:name': 'android.intent.action.VIEW' } }],
      category: [{ $: { 'android:name': 'android.intent.category.DEFAULT' } }],
      data: [{ $: { 'android:scheme': SCHEME } }],
    },
  ],
};

const source = (pkg) => `package ${pkg}

import android.os.Bundle
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate

/** Gerada por plugins/withQuickWindow.js. */
class QuickWindowActivity : ReactActivity() {
  // As telas nativas não se recriam a partir de um estado guardado.
  override fun onCreate(savedInstanceState: Bundle?) = super.onCreate(null)

  override fun getMainComponentName(): String = "${COMPONENT}"

  override fun createReactActivityDelegate(): ReactActivityDelegate =
    object : DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled) {
      override fun getLaunchOptions(): Bundle = Bundle().apply { putString("kind", intent?.data?.host) }
    }
}
`;

const STYLE = {
  $: { name: THEME, parent: 'AppTheme' },
  item: [
    { $: { name: 'android:windowIsTranslucent' }, _: 'true' },
    { $: { name: 'android:windowBackground' }, _: '@android:color/transparent' },
    { $: { name: 'android:windowNoTitle' }, _: 'true' },
    { $: { name: 'android:windowAnimationStyle' }, _: '@null' },
    { $: { name: 'android:backgroundDimEnabled' }, _: 'false' },
  ],
};

module.exports = (config) => {
  config = withAndroidManifest(config, (cfg) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(cfg.modResults);
    app.activity = [...(app.activity ?? []).filter((a) => a.$['android:name'] !== NAME), activity];
    return cfg;
  });
  config = withAndroidStyles(config, (cfg) => {
    const { resources } = cfg.modResults;
    resources.style = [...(resources.style ?? []).filter((s) => s.$.name !== THEME), STYLE];
    return cfg;
  });
  return withDangerousMod(config, [
    'android',
    (cfg) => {
      const pkg = cfg.android.package;
      const dir = path.join(cfg.modRequest.platformProjectRoot, 'app/src/main/java', ...pkg.split('.'));
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'QuickWindowActivity.kt'), source(pkg));
      return cfg;
    },
  ]);
};
module.exports.activity = activity;
module.exports.SCHEME = SCHEME;
module.exports.COMPONENT = COMPONENT;
