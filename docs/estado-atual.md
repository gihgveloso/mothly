# Mothly, estado do projeto em 28/12/2026

Leia também a spec e o plano em `docs/superpowers`. Onde divergirem, vale este arquivo.

## Pronto e testado
- Tasks 1 a 9 da etapa 1, no branch `etapa-1`, sem push e sem deploy.
- Supabase no projeto real: tabelas, funções, isolamento entre usuárias, login por código e SMTP do Gmail na porta 587.
- Visual conferido em celular, tablet e computador. A Giovanna deu a etapa 1 por feita em 27/12.

## Today nova, em 27/12
Pedido da Giovanna com prints do Yanny, feito antes da etapa 2. Faz parte dos blocos da spec em outras etapas.
- Em cima: semana, tarefa mais próxima com cronômetro, Your day, Tell me your day com a Lumi como microfone e Day rings. No computador a lista rola dentro do cartão.
- Embaixo, doze blocos em colunas: Sleep, Water, How do you feel, Meds and supplements, Move my body, Steps, My lists, Goals, Reading, Side quest, Cycle e Your stars. O botão Choose blocks mostra, esconde e ordena.
- Dados em `supabase/migrations/002_blocks.sql` (settings, day_extras, goals, list_items). Rodado em 27/12, e o isolamento das quatro tabelas passou no projeto real.
- O ciclo fica só no aparelho. Meds, Move e Sleep mostram rotinas diárias marcadas para o bloco, e marcar ali marca no dia.
- Ver outro dia da semana não abre o dia, então as rotinas só entram quando ele começa.
- Botões sempre em vidro (`--glow`), nunca chapados. Ícones discretos: ela achou os primeiros 3D e chamativos demais. Cycle, Goals e My lists não têm ícone.
- Blocos em fileiras de mesma altura (`BlockGrid`), três por linha a partir de 1500 px, dois a partir de 960 e um no celular. A última fileira nunca fica com buraco. A ordem sugerida junta alturas parecidas. **Arrange** troca dois blocos de lugar arrastando ou pelas setas, e Choose blocks volta à ordem sugerida.
- Vazio dentro do cartão se preenche com algo útil, como os últimos sete dias em Water, How do you feel e Reading.
- O Cycle é desenhado como fases da lua, a partir do dia do ciclo e não do céu. `src/art/blocos/lua.webp` substitui a lua provisória.
- O signo aparece solto, sem círculo em volta, que ela achou estranho.
- Signos em traço claro sobre preto: transformar a luminosidade em transparência e salvar em `src/art/signos/<sign>.webp` (nome em inglês, minúsculo).
- Imagens: prompts em `docs/assets/prompts-blocos.md`, originais em `assets-src/{clima,blocos,signos}`. `python3 scripts/cortar-imagens.py assets-src src/art` recorta tudo, e as novas entram sozinhas no app.
- Imagens em 28/12: todas recortadas em `src/art`, com os doze signos, os ícones de todos os blocos e a Lumi em três poses novas (`lumi-quest`, `minimum` e `sem-conexao`). Os ícones de clima ficam como estão, por decisão dela em 28/12. `assets-src/mariposa/folha-cozy.png` tem quatro poses aconchegantes; a dos livros pode servir à estante (Task 8), depois de gerada sozinha.
- Ela quer a Lumi em poses bem diferentes em cada situação, porque antes pareciam a mesma imagem.
- No menu Choose blocks todos os blocos têm imagem, padronizados. Na Today, Cycle, Goals e My lists continuam sem.
- Plan with AI: o modelo às vezes esquece uma tarefa, então `src/core/plan.ts` confere o plano, corrige choques e completa o que faltou. Funciona também sem a IA.
- Não entraram: Breathe, Edit e os coaches dentro dos blocos.

## O que ficou da etapa 1 para publicar
A etapa está encerrada em código. Estes itens não foram feitos ou confirmados e podem ser combinados com ela no próximo chat.
1. Feito em 27/12: `npm run test:ai` passou nas cinco frases, cerca de 1 segundo cada. `GEMINI_MODEL` é uma lista, `gemini-3.5-flash-lite,gemini-3.8-flash`, e o app passa para o próximo quando um falha. O ambiente do Claude não alcança o Gemini.
2. Login e questionário feitos em 27/12, com dados reais na tela. A frase principal, digitada e falada, com Undo, e o Arrange foram aprovados por ela.
3. Feito em 28/12: repositório `gihgveloso/mothly` e projeto `mothly` na Vercel, publicado e aberto no iPhone. Cada push no `main` publica sozinho. O git é da Giovanna: o Claude não faz commit, push nem troca de branch, só passa os comandos. O repositório é público por escolha dela, então nada de chaves, dados pessoais ou prints do Yanny no git.
4. Feito em 28/12: variáveis na Vercel. A integração do Supabase com a Vercel acrescentou outras, entre elas a `SUPABASE_SECRET_KEY`. O app não usa nenhuma, e falta confirmar se ela desconectou.
5. Roteiro do iPhone, no README. O microfone exige https.
6. Feito em 28/12: os commits usam o e-mail privado do GitHub dela. Os 50 primeiros ficaram com `planner@localhost`.

## Decisões de visual
- Nome do app: Mothly (moth com monthly), definido em `src/config.ts`. A pasta continua `planner`.
- Mascote: Lumi, a mariposa da lua. Aparece em um lugar por tela, sobre luz clara. A nuvem foi descartada.
- Vidro, gradientes desfocados e fundo quase preto. Letra Outfit, números em Doto. Tema azul em índigo violeta.
- Navegação com ícones em quadradinhos de vidro. O ativo brilha em lilás e rosa, nunca em amarelo. Barra lateral com gradiente bem leve.
- Humor com ícones de clima. Sono em arco de risquinhos com lua (Short, Almost, Good, Long). Anéis de pérolas pequenas com luz por dentro. Pedras grandes e irregulares foram recusadas. Pontos da linha do tempo também com luz.
- Água: ao mudar, o nível sobe com inércia, a superfície balança e se acalma. Sem jato caindo, que foi recusado. A partir de 1500 px, a tela Today usa três colunas e ocupa a janela toda.
- Linguagem próxima do Yanny, sem copiar nome, mascote, ilustrações nem textos.
- Interface em inglês, frases em português ou inglês. Rotinas livres; remédios com "Never move or skip it".

## Como trabalhar aqui
- Originais das imagens em `assets-src` (fora do git), recortadas em `src/art` como webp. Prompts em `docs/assets`.
- Os humores e o sono da mariposa ficaram em `assets-src/mariposa` e podem servir aos coaches.
- `npm test` usa o Supabase real se houver `.env.local` e apaga as contas temporárias no fim.
- `node_modules` na pasta é do Windows. Um ambiente Linux deve trabalhar em um clone do GitHub público, testar lá e só então copiar os arquivos mudados para a pasta, depois de conferir que ela está limpa e no mesmo commit. Nunca mexer no git da pasta.
- O Safari não pode ser testado fora do iPhone dela. No Chrome, `Emulation.setSafeAreaInsetsOverride` simula a área do relógio.

## Depois
O plano da etapa 2 está em `docs/superpowers/plans/2026-12-28-planner-etapa-2.md` e foi aprovado em 28/12, na ordem A, B, C e D.

Entrega A publicada e conferida por ela no iPhone em 28/12: anéis, faixa do topo, abertura sem internet, e frases que alcançam Reading, Steps e My lists com Undo. `003_phrase.sql` já rodou. Sem internet, o microfone e o adicionar não funcionam, como na spec, e ela disse que não precisa mudar. Nos lembretes, o nome do remédio aparece na tela bloqueada, por escolha dela.

Entrega B publicada em 28/12, com `004_calendar.sql`, e conferida por ela no iPhone, junto com o arrasto. A seguinte foi a C, descrita abaixo.
- My week com semana, mês, áreas, repetições, aniversários, ciclo lido do aparelho e importação de .ics.
- Pedido dela em 28/12: as rotinas aparecem nos dias à frente e podem ser arrumadas antes. O que é só previsto tem id `<rotina ou série>:<data>` e é escrito no banco quando alguém mexe nele (`writeFirst` em `src/core/series.ts`).
- Também pedido dela: "Every day" virou "Routines", e cada rotina ou tarefa escolhe seus dias (todos, dias de semana, fim de semana ou um a um). Frases que repetem também funcionam.
- Chips embaixo do Day rings com as cores do tema e espaço para o brilho, aprovados por ela. Tocar num chip leva o bloco ao meio da tela.
- Pedido dela, publicado em 28/12: arrastar tarefas na My week para outro dia e horário, de 15 em 15 minutos, com Undo. No celular é preciso segurar antes de arrastar, a lista muda só o dia e a visão nova **Hours** (três dias) muda também o horário. O que se repete move só aquela vez, e aniversário não se arrasta. Lógica em `src/components/useDrag.ts`, sem SQL novo.
- Na aba do navegador, as duas barras têm uma cor só (`--browser`, igual à de `src/theme.ts`), e o degradê termina nela. No app instalado o degradê vai até a borda, aprovado por ela.
- Pedido dela, publicado em 28/12: sem faixa escura no topo do iPhone (atrás do relógio só há desfoque, sem cor própria, e `--top` e `--base` continuam o degradê em volta da página), e todas as folhas (`Sheet`) com título e X fixos, só o conteúdo rola. `TaskSheet` agora usa `Sheet`.

Entrega C publicada em 28/12 no commit `dcd614a`, com `005_notes_goals_books.sql`, e conferida por ela no iPhone. A seguinte é a D, descrita abaixo.
- Notes: uma nota é um item de My lists com detalhes, e as pastas são as listas. All, Recent e uma etiqueta por pasta. Se a mesma nota mudou em outro aparelho, ficam as duas versões. Marcar grava só a marca.
- Goals: cada meta tem ano, passo pequeno e data em que foi alcançada. Put it in my day põe o passo no dia uma vez, e marcar conta para a meta. Em dezembro a aba abre no ano seguinte. O bloco da Today usa o mesmo `GoalCard` e só mostra metas em andamento.
- Livros: estante em Reading (`Shelf`), refeita em 28/12 com uma referência dela: livros foscos e juntos, de alturas e larguras diferentes, autor ao lado do título, prateleira com luz, em ameixa, rosa seco, lilás, pérola, índigo e champanhe. Vizinhos nunca repetem a cor. As páginas do dia, faladas ou no botão, avançam o livro aberto quando há só um. Com dois, a frase pergunta qual, e essa pergunta é feita pela API e não pelo modelo. "Li até a página 80" virou `reach_page`. Livro novo já começado não soma páginas ao dia.
- `useSaving`, `useItems`, `useGoals` e `useBooks` dividem o que antes estava em `useBlocks`.
- Três poses novas da Lumi, `lumi-books`, `lumi-notes` e `lumi-goals`, aparecem quando a estante, Notes e Goals estão vazias.
- `npm run test:ai` passou nas 12 frases em 28/12, com a de livros.

Entrega D (Tasks 9 a 12) escrita e testada em 28/12, na pasta e sem commit. `006_reminders.sql` roda no Supabase **antes** do push. Os lembretes ainda dependem das chaves, com o passo a passo no README, em Lembretes. Falta conferir no iPhone um aviso real com a tela bloqueada e o atalho dos passos. Com isso a etapa 2 termina.
- Remédios e refeições: uma rotina pode ir com café, almoço, jantar ou hora de dormir (`anchor`). Os horários ficam em `Settings.meals` e mudam em Me. O horário da refeição também é escrito na rotina, então o resto do app não precisa saber de refeições. Mudar vale a partir de amanhã.
- Lembretes: cada rotina, tarefa ou repetição tem o seu "Remind me" (`remindMin`, em minutos antes). Remédio novo criado pelo bloco Meds já vem com lembrete na hora, e as rotinas antigas ficam sem até ela escolher.
- O `pg_cron` chama `private.send_reminders()` a cada minuto, e ela chama `/api/push` na Vercel em `mothly-gihgveloso.vercel.app`. Para isso a Vercel Authentication precisa estar desligada na produção. O domínio `mothly-gihgveloso.app` aparece no projeto, mas nunca foi registrado: não usar. Endereço e segredo ficam no Vault. O dia só é aberto pelo banco quando algo dele está na hora.
- Cada aparelho recebe cada aviso uma vez, no próprio fuso. O controle está em `private.sent`, e não em uma coluna de `tasks`, para um computador em outro fuso não calar o celular. Envio que falha é tentado de novo por até dez minutos, e aparelho que não existe mais é esquecido.
- Com os nomes escondidos, o nome do remédio nem sai do banco.
- `web-push` 4 não tem exportação padrão, só nomeada, e os tipos dele ainda são da versão 3.
- Passos: `log_steps(token, day, steps)` é a única função aberta a quem não fez login, só escreve passos e nunca diminui. O código aparece uma vez. O app Saúde não abre com o celular bloqueado, então o guia usa como gatilho a abertura de um app.
- Ciclo: "Make today lighter" aparece na menstruação ou com energia Low, só hoje e só até o dia virar minimum. Nada do ciclo sai do aparelho.

Os prints do Yanny chegaram em 28/12, e o que importa de My week e Notes está descrito no plano.

Coaches, para a etapa 3: cartões grandes e coloridos, três por linha no computador, cada um com o mascote vestido para o tema, nome e uma frase curta. A conversa tem respostas curtas, sugestões prontas acima do campo (planejar hoje, dia difícil, planejar amanhã), microfone, e um cartão que lista as mudanças propostas com recusar ou aceitar. No Mothly, quem aparece é a Lumi, com textos próprios.

Para depois, sem etapa definida: o app todo em português, com opção de idioma na aba Me (detalhes na spec).

## Celular antes de publicar

- `npm run phone` abre o app em `https://<IP do computador>:5174`, com certificado local. No `http://` da rede o navegador bloqueia o microfone e o `crypto.randomUUID`, então nada novo é criado. `npm run dev` continua para o computador.
- Me: cada rotina é uma linha que abre em folha própria e salva na hora. Choose blocks: chaves de mostrar, e a ordem fica atrás de "Change the order".
