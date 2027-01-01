// O módulo nativo do preenchimento repete coisas do app (cores, letras do gerador): aqui se garante que continuam iguais.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { palettes } from '../src/shared/ui/theme/tokens';

const main = join(import.meta.dirname, '../modules/vault-autofill/android/src/main');
const read = (file: string) => readFileSync(join(main, file), 'utf8');
const kotlin = (file: string) => read(`java/expo/modules/vaultautofill/${file}`);
const hex = (c: string) => {
  const m = /^rgba\((\d+),(\d+),(\d+),([\d.]+)\)$/.exec(c);
  return (m ? `#${[Math.round(Number(m[4]) * 255), ...m.slice(1, 4).map(Number)].map((n) => n.toString(16).padStart(2, '0')).join('')}` : c).toUpperCase();
};

describe('módulo do preenchimento', () => {
  it.each([['values', palettes.light], ['values-night', palettes.dark]] as const)('cores de %s iguais às do tema', (dir, c) => {
    const want = { bg: c.bg, card: c.card, text: c.text, text2: c.textSecondary, text3: c.textTertiary, line: c.hairline, accent: c.accent, ink: c.accentInk, on_accent: c.onAccent, warning: c.warning, warning_soft: c.warningSoft, scrim: c.scrim };
    const got = Object.fromEntries([...read(`res/${dir}/vault_colors.xml`).matchAll(/name="vault_(\w+)">([^<]+)</g)].map((m) => [m[1], m[2]!.toUpperCase()]));
    expect(got).toEqual(Object.fromEntries(Object.entries(want).map(([k, v]) => [k, hex(v)])));
  });

  it('gerador com as mesmas letras do domínio', () => {
    const domain = readFileSync(join(import.meta.dirname, '../../../packages/domain/src/vault/generator.ts'), 'utf8');
    for (const [name, group] of [['LOWER', 'lower'], ['UPPER', 'upper'], ['DIGITS', 'digits'], ['SYMBOLS', 'symbols']] as const)
      expect(new RegExp(`${name} = "(.+)"`).exec(kotlin('Generator.kt'))![1]).toBe(new RegExp(`${group}: '([^']+)'`).exec(domain)![1]);
  });

  it('nenhuma janela abre de fora, e as três portas do Android exigem a permissão dele', () => {
    const manifest = read('AndroidManifest.xml');
    for (const [, tag] of manifest.matchAll(/<activity ([^>]*)>/g)) expect(tag).toContain('android:exported="false"');
    for (const [, tag] of manifest.matchAll(/<service ([^>]*)>/g)) expect(tag).toMatch(/android:permission="android\.permission\.BIND_/);
    expect(manifest).not.toMatch(/INTERNET|QUERY_ALL_PACKAGES/);
  });

  it('num Intent só viajam o lugar, os ids dos campos e do item', () => {
    const keys = readdirSync(join(main, 'java/expo/modules/vaultautofill')).flatMap((f) => [...kotlin(f).matchAll(/put(?:ParcelableArrayList)?Extra\(([^,]+),/g)].map((m) => m[1]!));
    expect([...new Set(keys)].sort()).toEqual(['"credential"', '"fresh"', '"item"', '"limit"', '"new"', '"passwords"', '"pkg"', '"site"', '"typing"', '"user"', 'AutofillManager.EXTRA_AUTHENTICATION_RESULT'].sort());
  });

  it('o app que está na tela não consegue fingir um pedido do Credential Manager', () => {
    const service = kotlin('GlifeAutofillService.kt');
    const made = [...service.matchAll(/Intent\(this, [^)]*\)[^\n]*/g)].map((m) => m[0]);
    expect(made).toEqual(['Intent(this, type).putExtra("credential", false).putExtra("new", false)']);
  });

  it('toda janela bloqueia print e não oferece os próprios campos a outro gerenciador', () => {
    expect(kotlin('Window.kt')).toContain('WindowManager.LayoutParams.FLAG_SECURE');
    expect(kotlin('Window.kt')).toContain('IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS');
    const classes = Object.fromEntries([...kotlin('Windows.kt').matchAll(/class (\w+) : (\w+)\(\)/g)].map((m) => [m[1], m[2]]));
    expect(classes).toEqual({ DeliverWindow: 'VaultWindow', FillActivity: 'DeliverWindow', PickActivity: 'DeliverWindow', CreateActivity: 'DeliverWindow', SaveActivity: 'VaultWindow' });
  });
});
