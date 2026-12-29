# Responsivo "folha" — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** levar ao app o protótipo responsivo aprovado em 29/12/2026: todas as telas no mesmo padrão em celular, tablet, notebook e desktop.

**Architecture:** a navegação lateral fica na raiz, em volta da pilha de telas; `Screen` vira uma folha branca r26 quando a
janela tem 600 px ou mais; componentes compartilhados perdem a caixa dentro da folha. As telas só escolhem entre
`Columns` (principal + lateral), `Split` (lista + detalhe) ou janela de criação.

**Tech Stack:** Expo SDK 58, Expo Router, React Native Web, Reanimated, vitest.

**Spec:** protótipos responsivos (12 artifacts) aprovados pelo usuário.

## Global Constraints

- Celular < 600: barra flutuante de abas. Trilho de 76 de 600 a 1359. Barra de 244 (recolhível) a partir de 1360.
- A partir de 1500 a interface cresce por igual: `z = max(1, min(largura/1500, altura/740))`.
- Folha: r26, sem sombra; cabeçalho com título 22/600 à esquerda; corpo 16/28/28; sem cartões dentro.
- `Columns` a partir de 860 de corpo: lateral de 332 (392 a partir de 1200). `Split` a partir de 760 de janela.
- Só tokens; textos em pt-BR; reduzir movimento respeitado; Android e web; claro e escuro.
- Nada de recurso novo sem dados: a Galeria não existe no app e fica fora do menu.

## Review Focus

- Girar o tablet ou redimensionar com rascunho aberto: nada digitado se perde.
- Endereço aberto direto (`/nota/<id>`, criação): voltar e fechar caem na tela de origem.
- Item excluído com a lista ao lado: o detalhe não mostra item apagado.
- 360 px com textos longos: nada estoura nem encosta.
- Janela larga e baixa (1366×600): menu e janelas rolam.

## Tasks

1. **Medidas** — `shared/ui/theme/frame.ts`: `frameOf(width, height): Frame` (`kind`, `wide`, `split`, `scale`, `width`, `height`) e
   `scaleTokens`; tema por escala no `ThemeProvider`. Teste: `tests/frame.test.ts`.
2. **Menu e folha** — `SideNav`, `AppShell`, `Screen`, `BackHeader`, janela de criação, componentes sem caixa, `Columns`, `Split`,
   transições curtas em telas largas. Testes de `routeMotion` e `screenTransitions` atualizados.
3. **Telas por módulo** — Início, Agenda, Notas; Bíblia, Finanças, Investimentos; Compras, Dieta, Glife IA; Ajustes, Acesso, vínculos.
4. **Conferência** — 320, 384, 800, 1024, 1366, 1440, 1920 e 2560, nos dois temas; `pnpm lint`, `pnpm typecheck`, `pnpm test`;
   `AGENTS.md` e `STATUS.md` atualizados.
