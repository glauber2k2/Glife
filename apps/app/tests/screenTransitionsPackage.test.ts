import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const { transformSync } = require('@babel/core');

function loadStyleSnapshot() {
  const packageRoot = resolve(dirname(require.resolve('react-native-screen-transitions')), '../..');
  const sourcePath = resolve(packageRoot, 'src/stores/bounds/internals/links.ts');
  const source = readFileSync(sourcePath, 'utf8');
  // Executa os serializadores reais com o plugin que Metro usa, isolando apenas os imports nativos.
  const serializers = source.slice(source.indexOf('const syncLinkStatus'), source.indexOf('const createLinkSide'));
  const compiled = transformSync(`${serializers}\nglobalThis.snapshot = snapshotStyles;`, {
    filename: sourcePath, configFile: false, babelrc: false,
    plugins: [require.resolve('@babel/plugin-transform-typescript'), require.resolve('react-native-worklets/plugin')],
  });
  const context: { snapshot?: (value: unknown) => unknown; global: object } = { global: { Error } };
  runInNewContext(compiled.code, context);
  return context.snapshot!;
}

describe('compatibilidade do pacote com a transformação de worklets do Expo', () => {
  it('carrega sem referências circulares antes da inicialização', () => {
    expect(() => loadStyleSnapshot()).not.toThrow();
  });

  it('preserva valores e matrizes aninhadas, sem capturar funções ou objetos nativos', () => {
    const snapshot = loadStyleSnapshot();
    expect(snapshot({
      borderRadius: 24,
      opacity: { _isReanimatedSharedValue: true, value: 0.5 },
      shadowOffset: { width: 1, height: 1 },
      transform: [{ translateX: { _isReanimatedSharedValue: true, value: 8 } }, { matrix: [1, [{ _isReanimatedSharedValue: true, value: 5 }, null], () => 0, { opaque: true }, 'x'] }],
    })).toEqual({ borderRadius: 24, opacity: 0.5, transform: [{ translateX: 8 }, { matrix: [1, [5, null], 'x'] }] });
  });
});
