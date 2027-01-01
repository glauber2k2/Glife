/** PBKDF2 com SHA-256 (RFC 8018). */
export type Pbkdf2 = (password: Uint8Array, salt: Uint8Array, iterations: number, size: number) => Promise<Uint8Array>;
