# Abrir o cofre sem o Glife

`abrir-cofre.html` abre o backup das Senhas (`cofre-a.glifecofre` ou `cofre-b.glifecofre`) num computador, sem internet,
sem conta e sem o app. Precisa da senha-mestra ou do kit impresso.

1. Guarde uma cópia desta página junto do backup.
2. Dê dois cliques nela (Chrome, Edge ou Firefox), escolha o arquivo e digite a senha-mestra ou o código do kit.

A página não pode conversar com a internet (a política no topo dela proíbe) e não grava nada.

Mexeu na página? Rode `node tools/abrir-cofre/assinar.mjs` e `pnpm test`.
