# Status: 2026-11-28
- Tarefa atual: correção do app que fechava ao abrir (0.12.0/0.12.1) — versão 0.12.2
- Branch: open-finance (empilhada sobre integracao-ia-investimentos, que ainda espera o PR #6)
- Feito: causa achada no logcat do S23 (R8 apagava o construtor de WorkDatabase_Impl do WorkManager, trazido pelo expo-background-task); plugin `apps/app/plugins/withWorkManagerKeepRules.js` põe as regras de keep no proguard a cada prebuild; APK 0.12.2 instalado no S23 e abrindo sem crash
- Falta: conectar o Nubank em Ajustes → Open Finance; conferir telas no aparelho (360 dp, claro/escuro) — PENDENCIAS.md
- Atenção (riscos/decisões): todo módulo nativo novo pede testar o APK release (minificado) antes de entregar; local.properties da cópia C:\gl usa barras normais (C:/...); pendências menores da revisão do Open Finance seguem
- Último commit: 5bd3017
