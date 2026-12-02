import { defineConfig } from 'vitest/config';

// Cada arquivo de teste de banco aplica todas as migrações num PGlite novo; com ~28 arquivos em paralelo o `beforeAll`
// passa de 10 s em máquina carregada (ex.: Docker do Supabase local ligado).
export default defineConfig({
  test: { hookTimeout: 60_000 },
});
