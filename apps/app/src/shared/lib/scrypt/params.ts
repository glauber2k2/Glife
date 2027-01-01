// Contrato do scrypt (senha do app e senha-mestra do cofre): nativo no Android, JS no site.
export interface ScryptParams {
  N: number;
  r: number;
  p: number;
  dkLen: number;
}

/** Deriva `dkLen` bytes da senha (já em bytes) e do sal. Implementações devem seguir o RFC 7914. */
export type ScryptKdf = (password: Uint8Array, salt: Uint8Array, params: ScryptParams) => Promise<Uint8Array>;

/**
 * Teto de memória para o scrypt nativo (OpenSSL). Ele precisa de um pouco mais que 128 × r × N, e o padrão
 * de 32 MB recusa N = 2^15; o dobro sobra.
 */
export function scryptMaxmem({ N, r }: ScryptParams) {
  return 2 * 128 * r * N;
}
