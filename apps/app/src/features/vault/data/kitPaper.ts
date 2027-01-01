// O papel do kit de recuperação: código, QR com o mesmo código, data e o que fazer. Nenhum dado do dono.
import { encodeQR } from 'qr';

const pad = (n: number) => String(n).padStart(2, '0');
export const kitDate = (d: Date) => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;

/** Quadradinhos do QR num caminho só: `size` é o lado, já com a margem clara. */
export function kitQr(code: string): { size: number; path: string } {
  const rows = encodeQR(code, 'raw', { ecc: 'quartile' });
  return { size: rows.length, path: rows.flatMap((row, y) => row.flatMap((on, x) => (on ? [`M${x} ${y}h1v1h-1z`] : []))).join('') };
}

export function kitHtml(code: string, now: Date): string {
  const { size, path } = kitQr(code);
  const groups = code.split('-').map((g, i) => `<li><small>${i + 1}</small>${g}</li>`).join('');
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Kit de recuperação do Glife</title><style>
@page{margin:18mm}body{font:15px/1.5 system-ui,sans-serif;color:#111;max-width:640px;margin:0 auto}h1{font-size:24px;margin:0}
p{margin:0 0 10px}.d{color:#555;margin-bottom:22px}.c{display:flex;gap:28px;align-items:center;border:1px solid #999;border-radius:14px;padding:22px;margin:0 0 22px}
svg{width:170px;height:170px;flex:none}ol.g{list-style:none;display:grid;grid-template-columns:repeat(3,auto);gap:12px 26px;margin:0;padding:0;font:600 22px ui-monospace,monospace}
.g small{display:block;font:11px system-ui,sans-serif;color:#555}</style></head><body>
<h1>Kit de recuperação</h1><p class="d">Glife Senhas, ${kitDate(now)}</p>
<div class="c"><svg viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges"><path d="${path}"/></svg><ol class="g">${groups}</ol></div>
<p><b>Para que serve.</b> Abre o cofre de senhas se você esquecer a senha-mestra.</p>
<p><b>Como usar.</b> No Glife, abra Senhas, toque em "Esqueci a senha-mestra", escolha o kit e digite o código. O QR traz o mesmo código.</p>
<p><b>Sem o Glife.</b> Abra a página abrir-cofre.html num computador, com o arquivo do backup (cofre-a ou cofre-b) e este código.</p>
<p><b>Onde guardar.</b> Fora do celular, em lugar seguro. Quem tiver este papel e o seu backup abre o cofre.</p>
</body></html>`;
}
