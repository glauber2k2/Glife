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
- `inactiveBehavior: 'hide'` explícito em todas as plataformas para preservar edição, rolagem e estado ao abrir uma tela sobre outra. Tela inativa não deve receber toque nem foco acessível.
- Fundo de conteúdo definido pelo tema em toda a transição para evitar flashes claros no tema escuro.
- Guardas continuam separando exatamente os estágios ready, signed_out/unavailable e enroll_mfa/verify_mfa. A biblioteca integra com o Router; nunca substituir guardas por navegação imperativa.
- Origem de expansão identificada com namespace `today:note:<id>` para não misturar notas repetidas em outras listas. Medição da biblioteca no toque, navegação imediata; não usar o antigo ExpandProvider em paralelo.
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
