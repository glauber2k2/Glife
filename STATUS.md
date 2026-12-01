# Status: 2026-12-01
- Tarefa atual: APK 0.14.4 com transições contextuais concluído
- Branch: telas-guiadas; commits locais, sem push
- Feito: APK release arm64 (versionCode 28) e ZIP na pasta Glauber; assinatura igual à 0.14.3, alinhamento 16 KB e integridade aprovados; fontes de C:/gl conferidos em 943 arquivos; lint/tipos e 2008 testes aprovados; assembleRelease passou; RLS sem pendências, cadastro público desligado, TOTP ativo e buckets privados; auditoria sem alertas altos/críticos
- Falta: instalar e validar no Android físico e percorrer fluxos autenticados reais; sem ADB conectado; conferências anteriores de traduções offline e telas guiadas/webhook continuam pendentes
- Atenção (riscos/decisões): keep mantém efeitos/rascunhos com trabalho em segundo plano; patch da biblioteca 4.2.0 deve ser revalidado ao atualizar; cross-spawn 7.1.2 fixado para corrigir ferramenta Windows; alerta moderado preexistente no CLI PowerSync permanece; sem alterações remotas ou migrações nesta entrega
- Último commit: a4d10e5 (versão/dependências); documentação desta entrega em git log -1
