# Senhas (cofre) e antipausa: desenho (31/12/2026)

Situação: **aprovado pelo dono em 31/12/2026**, junto com o protótipo. Decididos por ele em 31/12/2026: cofre próprio no Glife
(caminho A), volta ao cofre pela digital **ou** pelo kit, e o mecanismo antipausa. Os itens com ◆ são escolhas de quem desenhou.

## Por quê
O dono acha o gerenciador que usa hoje difícil: às vezes a sugestão não aparece, ele não decora tudo e quer controle e acesso totais
ao que é dele. O app é de uso pessoal, com um só usuário, em celular e tablet Android, sem custo fixo.

## Metas
- Tocar num campo de login mostra a conta certa no teclado que ele já usa; um toque e a digital preenchem.
- **Quando a sugestão não aparece, a senha está a dois toques** (botão no painel rápido do Android).
- **Nenhuma falha isolada perde senhas:** esquecer a senha-mestra, perder o celular, errar uma edição, o Supabase sair do ar.
- Servidor, Glife IA, conector do Claude, busca, widgets e registros de erro nunca veem o conteúdo do cofre.
- Gerar, salvar, achar, trocar e exportar senhas é simples, com e sem internet.
- Supabase e PowerSync continuam ativos no plano grátis mesmo com o Glife parado por semanas.

## Fora desta entrega
- **Extensão do Chrome no computador.** No site, ele consulta e copia. A extensão terá desenho próprio.
- Teclado próprio: o preenchimento usa o serviço do Android com o teclado atual.
- **Passkeys** e códigos de dois fatores (TOTP) ◆. As passkeys continuam no gerenciador atual; os códigos, no autenticador atual.
- Cartões, endereços, anexos e compartilhar senha com outra pessoa ◆.
- Trocar a chave do cofre e cifrar tudo de novo ◆. Se um aparelho aberto for roubado, o remédio é trocar as senhas dos sites.
- Backup do restante do Glife (Fase 7).

## Anti-metas
- Dizer que é "impossível" perder ou invadir. O código não tem auditoria externa e a tela explica os limites.
- Preencher sem o toque do dono, em site parecido, ou em página sem HTTPS.
- Pedir que ele abandone o gerenciador atual antes de o teste de restauração passar.

## Abordagens
- **A. Cofre próprio, cifrado no aparelho e sincronizado: escolhida.** Usa o que o Glife já tem (PowerSync, scrypt, biometria).
  Custo: código de segurança nosso, sem auditoria.
- B. Bitwarden com atalho no Glife. Produto maduro, mas fora do Glife e sem o controle que ele quer.
- C. Cofre só no aparelho, com backup manual. Menor exposição, mas não chega ao tablet e perder o celular deixa só o último backup.

## Chaves

```
                       ┌─ senha-mestra (scrypt) ─────────┐
chave do cofre (VK) ◄──┼─ kit de recuperação (HKDF) ─────┤  cada caminho guarda a VK embrulhada
256 bits, aleatória    └─ digital (Android Keystore) ────┘  a VK nunca é gravada aberta
      └─► cifra cada senha (AES-256-GCM)
```

- **VK** nasce no aparelho e só existe aberta na memória, com o cofre aberto. Trocar a senha-mestra ou o kit reembrulha a VK;
  as senhas não são cifradas de novo.
- **Senha-mestra:** scrypt com N=2^17, r=8, p=1 ◆, parâmetros guardados no registro (dá para subir depois). Mínimo de 12
  caracteres e recusa das óbvias. A tela sugere uma frase de 5 palavras em português. É diferente da senha do app, que tem mínimo de 6
  caracteres e por isso **não** abre o cofre.
- **Kit:** código de 160 bits em Base32, em grupos, com dígito verificador, e QR com o mesmo código. Imprime ou salva em PDF pelo
  sistema. Traz a data e o que fazer, sem e-mail nem senha. A criação do cofre só termina depois de ele redigitar um grupo ◆.
- **Digital:** chave AES no Keystore, uma por aparelho, presa a biometria forte e anulada se uma digital nova for cadastrada. PIN do
  celular não serve. Cadastro novo de digital pede a senha-mestra ou o kit.
- **Voltar ao cofre:** com a digital num aparelho já liberado, ou com o kit em qualquer um, ele define outra senha-mestra. Quem usar a
  digital dele nesse aparelho também consegue: risco aceito pelo dono.
- Kit novo invalida o embrulho antigo no servidor. **Backups antigos continuam abrindo com o kit antigo**, e a tela avisa.
- A cada 30 dias o Glife pede a senha-mestra uma vez, com "Agora não", para ela não ser esquecida ◆.
- Limite conhecido: em JavaScript não dá para garantir que a memória foi limpa ao trancar. A referência é solta e a tela esvaziada.

## Dados
Migração nova, no padrão da casa (`vida_apply_standard`, FK composta, publicação `powersync`, `sync-streams.yaml`).

| Tabela | Campos além do padrão | Observação |
|---|---|---|
| `vaults` | `format`, `kdf` (JSON), `wrapped_master`, `wrapped_recovery`, `recovery_created_at` | uma viva por usuário |
| `vault_items` | `vault_id` | só o endereço do item e a lixeira |
| `vault_versions` | `item_id`, `sealed` (texto) | **só acrescenta**: cada edição é uma linha nova |

- O item atual é a versão mais recente (`created_at`, desempate pelo `id`). Edição offline em dois aparelhos não apaga nada: as duas
  versões ficam no histórico. O banco recusa `UPDATE` em `vault_versions`.
- `sealed` traz nome, usuário, senha, sites, apps, notas, favorito e data da troca, tudo cifrado. AES-256-GCM com nonce aleatório de 96 bits;
  id do cofre, do item e da versão entram como dado autenticado, então o servidor não troca um registro por outro sem ser notado.
  O texto é completado até múltiplos de 256 bytes ◆.
- O servidor vê: quantos itens existem, quando mudaram e o tamanho aproximado. Nada mais.
- Tipos: **Login** e **Nota segura** (PIN, Wi-Fi, chave) ◆.
- Lixeira de 30 dias, sem limpeza automática se o backup estiver parado ◆. Excluir de vez pede a digital.
- A chave embrulhada pela digital e a fila do preenchimento ficam só no aparelho.
- Cofre com `format` mais novo que o app: abre só para leitura e pede atualização.

## Não perder nada

| O que acontece | O que salva |
|---|---|
| Esqueceu a senha-mestra | digital num aparelho liberado, ou kit |
| Perdeu o celular | tablet, ou aparelho novo com a conta e a senha-mestra ou o kit |
| Editou ou apagou errado | histórico completo e lixeira |
| Supabase fora do ar, pausado ou apagado | cópia no aparelho e arquivo de backup |
| O Glife deixou de existir | página `abrir-cofre.html` + arquivo de backup + senha-mestra ou kit |
| Perdeu todos os aparelhos, a senha-mestra **e** o kit | **nada**. A tela diz isso ao criar o cofre |

- **Backup:** arquivo `.glifecofre` com as linhas cifradas e os embrulhos da senha-mestra e do kit. Abre sem servidor nem conta.
- Ele escolhe uma vez o lugar no seletor do Android (ex.: Google Drive) e o Glife atualiza sozinho após mudanças, no máximo uma vez por dia.
  Dois arquivos alternados, para uma gravação interrompida nunca estragar o único. Se o Drive não mantiver a permissão de gravar
  (**a provar no aparelho, etapa 1**), vira "Salvar backup" com um toque e lembrete mensal.
- Cada backup é relido e conferido antes de contar como feito. "Testar restauração" abre o arquivo com o kit ou a senha-mestra e compara
  com o cofre, sem alterar nada. O cartão de segurança mostra a data do último backup e do último teste.
- `tools/abrir-cofre/abrir-cofre.html`: página única, sem rede, que abre o backup num computador. Ele guarda uma cópia junto do arquivo.
- **Sair do aparelho** com mudanças não enviadas usa o mesmo aviso da galeria ("Enviar e sair").

## Preenchimento no Android
Módulo nativo novo, `apps/app/modules/vault-autofill` (Kotlin), sem abrir o React Native na hora de preencher.

- `AutofillService` com sugestão na barra do teclado (Android 11+) e em menu quando o teclado não a aceita.
- **Índice local:** sites, apps e **nomes de usuário**, cifrados por uma chave do Keystore que só funciona com o celular desbloqueado. É o
  que mostra a conta certa antes da digital. As senhas continuam cifradas pela VK. Quem estiver com o celular destravado na mão pode ver os
  nomes de usuário sugeridos, nunca as senhas ◆.
- **Espelho nativo:** a cada mudança, o app grava num arquivo privado a versão atual de cada item, ainda cifrada, com troca atômica. É de lá que o serviço
  lê com o Glife fechado; o banco continua sendo a fonte. Sair da conta apaga índice, espelho e chave da digital.
- Toque na sugestão → digital → preenche. Uma digital por preenchimento ◆. Se o e-mail já estiver escrito, a conta dele vem primeiro.
- A última opção é sempre "Buscar no Glife", para quando nada combinar.
- **Site certo:** o endereço informado pela página só vale se vier de um navegador conhecido (pacote e assinatura conferidos). Compara o
  domínio registrável pela Public Suffix List e exige HTTPS. App: pacote + assinatura, ligados na primeira vez que ele escolhe a senha ali.
- **Salvar:** depois de um login novo, o Android pergunta; o Glife confirma com a digital e grava. Senha igual não pergunta. Senha diferente
  oferece "Atualizar".
- **Gerar no cadastro:** campo de senha nova oferece "Criar senha forte". **O Glife grava antes de preencher**, então a senha nunca existe só no site.
- O que nasce no preenchimento vai cifrado para uma fila em arquivo e entra no banco ao abrir o app; só sai da fila com a gravação confirmada.
- **Credential Manager** (Android 14+): o mesmo módulo também atende apps que pedem senha por ele. Só senhas.
- **Botão no painel rápido** "Senhas": janela pequena, digital, busca, copiar. É o plano B oficial.
- Chrome precisa de um ajuste próprio ("preencher usando outro serviço"); a tela "Ativar preenchimento" guia e confere o que der para conferir.
  No Samsung Internet há relatos de falha com outros gerenciadores: testar no aparelho e dizer o resultado na tela.
- Limite: app que marca o campo como "não preencher" ou desenha o próprio campo não recebe sugestão de nenhum gerenciador.

## Gerador
Função pura em `domain/vault`, com sorteio criptográfico sem viés. Senha (8 a 64, padrão 20, com opções de letras, números, símbolos e "sem
caracteres parecidos") ou frase de palavras em português. Mostra a força e guarda as últimas 20 geradas, cifradas, por 30 dias ◆.

## Saúde das senhas
Fracas, repetidas e com mais de um ano, calculadas no aparelho com o cofre aberto. "Verificar vazamentos" é **opcional e desligado** ◆: consulta o Have
I Been Pwned enviando só os 5 primeiros caracteres do hash. Nunca a senha.

## Trazer e levar
- **Samsung Pass (`.spass`):** lido no próprio celular com a senha da exportação. O formato não é oficial e as descrições públicas divergem:
  precisa ser provado com um arquivo real na etapa 1. **O arquivo e a senha ficam com o dono**; ele testa no aparelho e informa só o resultado.
- **CSV** do Google/Chrome e do Bitwarden. É o plano B se o `.spass` falhar.
- Prévia antes de gravar: novas, iguais (puladas) e conflitos (as duas ficam). Tudo ou nada. No fim, lembra de apagar o arquivo.
- **Exportar:** backup cifrado, ou CSV aberto com senha-mestra e aviso de que o arquivo sai sem proteção.

## Trancar e esconder
- O cofre tranca junto com o app, ao apagar a tela e após 5 min parado ◆ (1, 5 ou 15).
- Copiar marca o conteúdo como sensível e limpa em 60 s ◆. O histórico do teclado Samsung precisa ser testado.
- **Só nas telas do cofre** o Android bloqueia print e esconde a prévia nos recentes ◆. A decisão de 24/11/2026 (prints liberados) segue no resto.
- Senha oculta por padrão; "Mostrar" vale até sair da tela.
- Fora do grafo de links: sem `glife://`, sem busca universal, sem IA, sem MCP, sem widget. Um teste barra o contrário.
- Site: abre com a senha-mestra a cada visita, nada da VK é gravado no navegador e uma política de conteúdo (CSP) restringe os scripts. Fica
  registrado que o site é o elo mais fraco, porque o código vem da rede a cada visita.

## Antipausa
Regras lidas em 31/12/2026 nas páginas oficiais:
- **Supabase:** pausa o projeto grátis com pouca atividade de banco em 7 dias; "algumas requisições por dia" bastam. Avisa por e-mail cerca de uma
  semana antes. Dá para retomar por até 1 ano. A página não diz nada contra nem a favor de chamadas agendadas.
- **PowerSync:** desativa a instância grátis sem publicação nem **conexão de cliente** por mais de 7 dias. Volta publicando de novo.

Só manter o Supabase não basta, porque a sincronização cairia do mesmo jeito.

- **`glife-vigia`:** Worker separado na Cloudflare (`apps/vigia`), com agenda de 6 em 6 horas. A cada rodada: entra com uma **conta-robô**, chama a
  função SQL `keep_alive()`, que grava o horário, e abre por alguns segundos uma conexão de sincronização no PowerSync.
- **Conta-robô sem acesso a nada:** sessão sem segundo fator (`aal1`), que o banco e o `sync-streams.yaml` já recusam. A `keep_alive()` só aceita o id
  dessa conta e só grava a própria linha em `private.keep_alive`. E-mail e senha dela ficam nos segredos do Worker.
- **Aviso:** o Worker guarda o resultado de cada serviço. Ajustes › Dados mostra "Servidores ativos, último sinal há 2 h"; com mais de 48 h sem sinal, o
  Glife avisa.
- O Worker não tem endereço público e nunca registra segredos nem respostas.
- Alternativas: GitHub Actions desliga agendas de repositório público após 60 dias sem atividade; `pg_cron` roda dentro do próprio banco e não há garantia de
  que conte como uso; tarefa no celular depende de o Android não adormecer o app.
- **Não é garantia:** as duas empresas podem mudar a regra. Por isso o cofre funciona sem servidor e o backup fica fora dele.

## Telas
Padrão "folha" e Cobalto. Protótipo: artifact "Glife Senhas".

| Rota | Tela |
|---|---|
| `/senhas` | trancado, lista com busca, saúde; item aberto ao lado a partir de 760 |
| `/senhas/[id]` | senha aberta, histórico, sites e apps |
| `/senhas/nova` e `/senhas/[id]/editar` | formulário com gerador |
| `/senhas/criar-cofre` | explicação, senha-mestra, kit, digital |
| `/senhas/recuperar` | digital ou kit, nova senha-mestra |
| `/senhas/importar` | origem, arquivo, prévia, fim |
| `/senhas/seguranca` | backup, teste, kit, aparelho, tempo de trancar, preenchimento |
| `/senhas/lixeira` | lixeira |
| fora do app | sugestão no teclado, confirmar salvar, criar senha, painel rápido |

## Ordem de entrega
Cada etapa termina utilizável, com testes, e conferida no aparelho.

0. **Antipausa.** Independente do cofre; protege o Glife já.
1. **Provas no aparelho** (descartáveis): regravar arquivo no Drive, ler um `.spass`, sugestão no teclado Samsung, Chrome e Samsung Internet.
2. **Cofre.** Chaves, tabelas, criar, abrir, recuperar, lista, item, histórico, lixeira, gerador, backup e teste de restauração.
3. **Trazer senhas.** Samsung Pass e CSV, exportar.
4. **Preenchimento.** Serviço, salvar, gerar, painel rápido, Credential Manager.
5. **Saúde** e vazamentos.

**Só com o ok do dono, em cada vez:** aplicar migração, publicar `sync-streams.yaml`, publicar o Worker, criar a conta-robô (ele cria e guarda a senha),
publicar o site. Antes da etapa 4 terminar, revisão de segurança do módulo inteiro.

## Testes
- Domínio: ida e volta da cifra, vetores fixos iguais em Kotlin, Node e navegador, registro trocado ou alterado é recusado, kit com erro de digitação,
  versão mais recente, gerador sem viés, domínio registrável (`banco.com.br` contra `banco.com.br.golpe.com`), leitura de `.spass` e CSV fictícios.
- Banco (PGlite): RLS e segundo fator, `UPDATE` recusado em versões, FK entre usuários, `keep_alive()` só para a conta-robô.
- App: queda entre gerar e preencher, fila importada duas vezes, backup interrompido, digital nova, dois aparelhos editando offline.
- Barreira: nenhum texto do cofre em busca, IA, MCP, widgets, links ou registro de erro.
- À mão: os dois aparelhos, modo avião, 360 dp, claro e escuro, e restaurar um backup sem conta.

## Fica com quem constrói
Divisão dos arquivos, formato binário do embrulho, biblioteca da Public Suffix List, lista de palavras, textos menores e o protocolo da conexão curta com o
PowerSync (se a conexão mínima não contar, usar o SDK deles num processo agendado).

## Preenchimento: o que ficou decidido ao construir (01/01/2027)
Plano em `docs/superpowers/plans/2027-01-01-preenchimento.md`. Código em `apps/app/modules/vault-autofill` e `features/vault/data/fillSync.ts`.

- **Chave própria** no Keystore, separada da que abre o cofre no app: ligar pede a digital, e uma digital nova anula.
- **A fila é a única cópia** até o app gravar no banco: o arquivo vai ao disco antes de preencher e só sai depois da confirmação. Sair da
  conta recolhe a fila antes de apagar; a de um cofre que não está neste aparelho fica, cifrada.
- **Navegadores:** só os da lista pública do Google (pacote e assinatura de lançamento). Página `http` não recebe sugestão nem
  preenchimento. Se o navegador não diz se é `https`, pede confirmação.
- **App ligado** = `pacote#assinatura`. Pacote sozinho (importado) é palpite: confirma uma vez. Assinatura diferente da guardada não aparece.
- **Quem abre a janela do Glife é o app que está na tela**, e ele pode acrescentar dados ao pedido, mas não trocar os que já estão. Por
  isso o serviço preenche todos os que as janelas leem, inclusive `credential` e `new`. Sem isto, um app se passaria por outro. Há teste.
- O Chrome não chama nenhum gerenciador em página `http`: ali só o botão do painel.
