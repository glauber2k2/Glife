# Transições de navegação do Glife

## Intenção e autorização

Aplicar `react-native-screen-transitions` à navegação do sistema, escolhendo o movimento pelo contexto e tornando a troca de telas fluida e sofisticada. O usuário escolheu a biblioteca e delegou explicitamente a análise e a aplicação em todas as telas; as decisões visuais abaixo são do implementador, dentro desse pedido.

## Estado encontrado e restrições

- Expo SDK 58 / Router 58, React 19.3, React Native 0.88, Reanimated 4.7.1, Gesture Handler 3.3 e Worklets 0.13. `react-native-screen-transitions` 4.2.0 declara esses intervalos compatíveis. Instalar pelo Expo, sem atualizar o SDK nem os pares existentes.
- Um Stack raiz protege as rotas por estágio de autenticação; quatro abas usam `expo-router/js-tabs`, com estado preservado. Não alterar guardas, provedores de sessão, persistência, dados ou regras de negócio.
- Todas as telas têm cabeçalhos próprios. A raiz usa opções nativas repetidas; parte das rotas recebe opções implícitas. A seleção de movimento passará a uma política central que também cobre rotas futuras.
- Notas no Início usam uma expansão artificial que aguarda 400 ms antes de navegar e depois esmaece um retângulo vazio. Substituir por expansão real da tela pela biblioteca, sem espera por temporizador.
- Design Cobalto, temas claro/escuro e dimensões estreitas (360 dp). Valores visuais e durações ficam em tokens.
- `volta=1` indica replace para trás. Manter sentido invertido; o gesto de voltar deve acompanhar a transição.
- Reduzir movimento: somente opacidade em 160 ms, sem deslocamento, escala, expansão ou gestos que movimentem a tela.

## Abordagens

1. **BlankStack integrado ao Expo Router (escolhida pelo implementador):** motor de transições da biblioteca no Stack raiz, configuração central por contexto e opções de retenção explícitas. Oferece o mesmo controle no Android e web, mantém URLs e guardas do Router e dispensa o adaptador nativo que converte telas em modais transparentes.
2. **Adaptador do native-stack:** preserva mais primitivas nativas, mas adiciona uma camada de compatibilidade e apresentação modal transparente. Menos adequado para renovar toda a navegação, que já desenha seus cabeçalhos.
3. **Somente ajustes das animações atuais:** simples, mas não atende à biblioteca escolhida nem permite a expansão real dos cards.

## Distribuição de animações

| Contexto | Rotas | Movimento e motivo |
|---|---|---|
| Entrada e troca de contexto | `(tabs)`, entrar, verificação, não encontrado | Esmaecimento; não sugerir uma hierarquia inexistente |
| Navegação hierárquica | Ajustes, listas secundárias, contas, investimentos, faturas, pastas, tags e demais detalhes | Deslizamento lateral com paralaxe discreta e leve recuo da tela anterior; voltar faz o inverso |
| Criar e editar | Rotas `novo`, `nova`, `editar`, `formulario`, `nova-conta`; nota com `nova=1` | Entrada vertical curta e opacidade, retorno mais rápido; sem gesto de descartar formulário |
| Ferramentas temporárias | Busca, caixa de entrada | Entrada por baixo com recuo sutil do contexto; gesto vertical só onde não conflita com edição |
| Conversa | IA | Subida curta com opacidade; sem gesto vertical concorrendo com rolagem/teclado |
| Leitura | Capítulos e busca da Bíblia | Deslizamento horizontal curto com opacidade; navegação anterior inverte o sentido, sem zoom de texto |
| Card para nota | Notas fixadas/recentes do Início com origem identificada | `bounds(source).navigation.zoom()`, aplicado à tela real; abrir por URL ou origem indisponível usa detalhe normal |
| Abas principais | Início, Agenda, Notas, Finanças | Preservar o navegador de abas e estado; deslizamento direcional de 8% da largura, escala sutil e opacidade; primeira exibição sem zoom forte |

Todas as rotas, inclusive as não declaradas individualmente, passam pela política raiz. As abas são cenas de um navegador próprio; usam Reanimated existente com a mesma linguagem de movimento, sem instalar outro navegador de abas. Folhas, diálogos e etapas internas já têm movimento próprio e não recebem uma segunda animação de tela.

## Arquitetura e comportamento

- `routeMotion.ts`: seleção pura de perfil por nome/params e geometria worklet testável; fallback hierárquico para rotas desconhecidas. Não lê dados de features.
- `screenTransitions.ts`: adapta perfil, tema e acessibilidade a `BlankStackNavigationOptions`. Interpoladores executados na UI; sem timers de navegação. Durações de entrada 240–420 ms, saída 240 ms, redução 160 ms; curvas dos tokens.
- Metadados de direção acompanham o destino para que replace para trás seja coerente também na tela de saída. Perfil e direção devem vir do condutor da transição, não de uma rota inativa.
- `inactiveBehavior: 'keep'` explícito em todas as plataformas para preservar edição, rolagem, estado e efeitos ao abrir uma tela sobre outra. A revisão demonstrou que `hide` desconecta efeitos com duas telas sobrepostas e executaria o cleanup de descarte de nota vazia. O isolamento por foco bloqueia toque, teclado e acessibilidade sem interromper os efeitos do editor. Isso preserva o comportamento de telas montadas, com custo de manter seu trabalho em segundo plano.
- Fundo de conteúdo e host estável atrás do Stack definidos pelo tema para evitar flashes claros durante crossfade no tema escuro.
- Guardas continuam separando exatamente os estágios ready, signed_out/unavailable e enroll_mfa/verify_mfa. A biblioteca integra com o Router; nunca substituir guardas por navegação imperativa.
- Origem de expansão identificada como `today-note-<id>` (sem dois-pontos, reservados para grupos pela biblioteca) para não misturar notas repetidas em outras listas. `zoom()` inicia a solicitação da medição antes de consultar o link; navegação imediata, sem o antigo ExpandProvider. URLs com a origem anterior são normalizadas para a chave visual segura.
- A chave da rota inicial sobrevive à troca de tema. `experimental_animateOnInitialMount` é ativado para chaves posteriores, incluindo replace na posição zero, sem animar novamente o lançamento inicial.
- Gestos de saída apenas em rotas de consulta conhecidas. Editores, notas com zoom, formulários e compras com rascunho continuam com o mesmo perfil visual, sem gesto que descarte a entrada.
- Sem origem medida, expansão deve ter fallback lateral seguro. Sem reduzir movimento, formas decorativas não terão giros, bounce exagerado ou zoom que prejudique leitura.

## Verificação

- Testar política com rotas concretas de todos os módulos e com o inventário físico de rotas: nenhuma rota existente deve escapar da classificação.
- Testar geometria no início, meio e fim, nos sentidos de ida/volta, larguras 360 e 1440 e progresso além do intervalo. A tela ativa termina opaca, sem deslocamento/escala/raio residual.
- Testar redução em todos os perfis e direção de replaceBack. Testar fallback de origem ausente e seleção de perfil com parâmetros de nota nova.
- Executar lint, typecheck, suíte completa e exportações Metro web/Android. Revisão independente do diff contra a especificação.
- Verificar runtime quando houver navegador/aparelho acessível; autenticação permanece com o usuário. Registrar explicitamente o que foi visto e o que ficou limitado ao build/testes.

## Fontes técnicas

- https://screen-transitions.esjr.org/installation/
- https://screen-transitions.esjr.org/expo-router/
- https://screen-transitions.esjr.org/navigation-zoom/
- Código e tipos publicados no pacote 4.2.0 do npm (consultados antes de implementar).

## Compatibilidade verificada durante a implementação

O navegador reproduziu dois erros na versão 4.2.0: worklets de serialização se capturavam antes da declaração, impedindo a inicialização; e o retorno chamava `runOnUISync`, que não existe no runtime web. O patch versionado `patches/react-native-screen-transitions@4.2.0.patch`, aplicado por `pnpm.patchedDependencies`, usa um worklet com recursão interna e publica o fechamento diretamente no web, mantendo a execução na UI no nativo. Cobre TypeScript, ESM e CommonJS. O teste executa o serializador real com o plugin Worklets do Expo; o navegador verifica ida/volta e retenção de rascunho. Manter o patch ao instalar o lock; reavaliar ao atualizar a biblioteca.

## Resultado da revisão e da verificação

- Revisão independente: correções para início do zoom e namespace de origem, preservação dos efeitos de editores, isolamento acessível/teclado, replace com pilha de uma rota, host opaco no tema escuro e gestos restritos a consulta. Sem itens menores adiados.
- `pnpm lint`: sem erros ou avisos. `pnpm typecheck`: aprovado.
- `pnpm test`: 2.008 testes aprovados (Supabase 238, domínio 855, app 915). Casos novos observados falhando antes das respectivas correções, incluindo a transformação do pacote pelo plugin Worklets real.
- Exportações Metro web e Android/Hermes aprovadas após os patches. Integração local por fast-forward no checkout principal e `pnpm install --frozen-lockfile` aprovadas; lint, tipos e 2.008 testes repetidos nesse checkout. O Expo foi reiniciado na porta 8081, com resposta `packager-status:running` e tipos das rotas regenerados.
- Navegador Chromium: 13 verificações aprovadas. Produto exportado carregou o login real sem erro. Fixture com o motor real e os mesmos interpoladores verificou deslizamento, isolamento do fundo, retenção de rascunho e de efeitos com duas rotas sobrepostas, zoom com apenas a origem medida, repouso em identidade, replace anterior/seguinte sem histórico, redução de movimento, host escuro opaco e viewport de 1440 px; entrada inicial em 360 px. Nenhum erro de runtime ao final.
- Decisões do implementador: manter cenas e efeitos ativos para não executar cleanup de editores ao cobri-los (algum trabalho em segundo plano permanece); fixar a biblioteca em 4.2.0 com patch reproduzível em cada instalação (a atualização da dependência exige revalidá-lo).
- Limite da validação: sem aparelho ADB conectado. Os fluxos do produto após o login não foram percorridos com a conta do usuário; os testes visuais desses movimentos usaram a fixture sem seus dados. TalkBack, teclado e fluidez no Android físico continuam como conferência no aparelho. As exportações não equivalem a um APK novo.
