// Depois de mexer em abrir-cofre.html: refaz a política (CSP) com o hash do script e do estilo. `node tools/abrir-cofre/assinar.mjs`
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const file = new URL('./abrir-cofre.html', import.meta.url);
const html = readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
const hash = (tag) => `'sha256-${createHash('sha256').update(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`).exec(html)[1]).digest('base64')}'`;
const csp = `default-src 'none'; script-src ${hash('script')}; style-src ${hash('style')}; base-uri 'none'; form-action 'none'`;
writeFileSync(file, html.replace(/(Content-Security-Policy" content=")[^"]*/, `$1${csp}`));
