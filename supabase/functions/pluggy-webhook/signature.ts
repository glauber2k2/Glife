// Assinatura dos webhooks da Pluggy: `X-Pluggy-Signature: t=<unix>,v1=<hex>`, com v1 = HMAC-SHA256(segredo, "t.corpo").
// Comparação em tempo constante e janela de 5 minutos contra reenvio.
const TOLERANCE_S = 300;
const enc = new TextEncoder();

async function hmacHex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(message)));
  return Array.from(sig, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function safeEqual(a: string, b: string): boolean {
  const x = enc.encode(a);
  const y = enc.encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

export async function signPayload(rawBody: string, secret: string, unix: number): Promise<string> {
  return `t=${unix},v1=${await hmacHex(secret, `${unix}.${rawBody}`)}`;
}

export async function verifySignature(header: string | null, rawBody: string, secret: string, now: Date): Promise<boolean> {
  if (!header) return false;
  const parts = Object.fromEntries(header.split(',').map((p) => p.trim().split('=') as [string, string]));
  const t = Number(parts.t);
  const v1 = parts.v1;
  if (!Number.isInteger(t) || !v1 || !/^[0-9a-f]+$/i.test(v1)) return false;
  if (Math.abs(now.getTime() / 1000 - t) > TOLERANCE_S) return false;
  return safeEqual(await hmacHex(secret, `${t}.${rawBody}`), v1.toLowerCase());
}
