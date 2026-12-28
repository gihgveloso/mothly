# Mothly, documento do projeto

27 de dez. de 2026

## Objetivo e limites

Um planner para uso próprio, com as funções do Yanny, em que uma frase falada ou digitada organiza o dia. Ele é instalado como app no celular e no computador, fica em inglês no início e já nasce preparado para receber outras pessoas depois.

O teste principal é dizer “took my vitamins, two glasses of water and gym at 6” e ver as três coisas acontecerem, com a opção de desfazer. As vitaminas são só um exemplo. As rotinas são da pessoa, com nome, hora e quantidade livres (no caso da Giovanna, os remédios), e a frase pode ser dita em português.

Ficam de fora, por enquanto, a página de vendas, os pagamentos, os presentes e o compartilhamento entre amigas. O app também não pode punir quem falha um dia, ou seja, nada de marcas vermelhas nem de sequências zeradas. Nome, mascote, ilustrações e textos serão próprios, sem copiar os do Yanny.

## Caminhos considerados

O caminho escolhido foi o C, porque sincroniza os aparelhos e evita refazer o armazenamento quando houver mais usuárias.

| Caminho | Ganho | Custo | Decisão |
| --- | --- | --- | --- |
| A. Tudo no aparelho, sem IA | Rápido, gratuito e sem servidor | Só entende formatos simples e não tem coaches | Descartado |
| B. IA com dados no aparelho | Frases livres e coaches, sem login | Celular e computador não sincronizam | Descartado |
| C. IA com login e sincronização | Mesmo planner nos dois aparelhos | Mais trabalho no começo | Escolhido |

## Funções em três etapas

Cada etapa termina em um app utilizável. A navegação tem seis abas, Today, My week, Notes, Coaches, Goals e Me.

### Etapa 1, o dia de hoje

- Login e um questionário curto sobre o que importa agora e a que horas o dia começa
- Frase por voz ou texto, que marca itens, anota água e cria ou move compromissos, sempre com desfazer
- Linha do tempo com manhã, tarde e noite, tarefas fixas ou flexíveis, duração e próximo item
- Botão Shift para reorganizar o dia quando houver atraso
- Copo de água, anel de sono e humor representado pelo clima
- Modo “minimum” para dias difíceis, que reduz o plano a três coisas pequenas e leva o resto para amanhã (uma rotina diária apenas sai de hoje, porque amanhã já terá a sua)
- Correção à mão de tudo o que foi registrado, seja água, sono, humor ou uma tarefa marcada por engano
- Aba Me com rotinas, tema, meta de água e sair
- Pontuação do dia

### Etapa 2, a organização

- Calendário semanal e mensal, com cores por área, aniversários, repetições e importação de arquivos .ics
- Lembretes por notificação
- Notas e listas de compras, casa e ideias
- Suplementos ligados às refeições ou à hora de dormir
- Passos, anotados por você ou enviados uma vez por dia por um atalho do iPhone que lê o app Saúde
- Estante de livros
- Metas do ano com o motivo, um plano “se acontecer isto, faço aquilo” e um passo pequeno colocado no dia
- Ciclo, com sugestão de dia mais leve

### Etapa 3, os extras

- Doze coaches, que são o principal, fitness, pilates, comida e água, sono, dinheiro, conteúdo, estilo, idiomas, estudos, casa e desafios
- Sugestões dos coaches que só entram no plano depois do seu sim
- Conversa por voz
- Treino guiado com bonequinho, anel de repetições, contagem falada, planos de quatro semanas e confete
- Desafios de 5 a 31 dias e missões extras
- Medalhas em cinco níveis de raridade
- Respiração guiada e horóscopo do dia

### Para depois, o app todo em português

Pedido em 27/12/2026, ainda sem etapa definida. Uma opção de idioma na aba Me, inglês ou português, muda todos os textos do app, ou seja, telas, avisos, erros, datas, perguntas e respostas da IA, e o e-mail com o código. Os títulos das tarefas continuam no idioma em que foram ditos.

## Visual

O clima segue as telas do Yanny (celular e web), com fundo de fumaça escura iluminado por gradientes desfocados em pérola, rosa e violeta, cartões de vidro e números pontilhados. A letra é sem serifa, fina nos títulos e mais forte na ênfase. No celular a navegação é uma barra de vidro flutuante, e no computador é um painel lateral, com a tela Today em duas colunas. O mascote aparece em um lugar por tela, sobre uma luz clara para não se camuflar, e o humor usa ícones de clima.

Haverá também um tema claro e um azul. O mascote será um personagem novo, com uma versão para cada coach. As ilustrações podem ser geradas no Higgsfield, como no Pantry Pop, e eu mostro as opções antes de usar créditos.

## Como funciona por dentro

O app é feito em React e TypeScript, com o banco no Supabase e a IA chamada apenas pelo servidor.

```
App instalado (iPhone e computador)  <->  Servidor na Vercel (guarda a chave)  <->  Gemini
        |
     Supabase (login e dados)
```

Quando você fala, o app grava o áudio e o envia ao servidor. O Gemini devolve uma lista de ações, como marcar um item ou somar água, o servidor confere o formato e o app aplica tudo mostrando onde cada coisa foi parar. Gravar o áudio evita depender do reconhecimento de voz do navegador, que costuma falhar em apps instalados no iPhone.

Cada linha do banco pertence a um usuário e só ele consegue lê-la. O ciclo é a exceção, pois fica guardado apenas no aparelho e não vai para o banco nem para a IA. Os coaches recebem o resumo do dia, das metas e do sono.

Os lembretes usam notificações da web, disparadas por uma tarefa agendada no Supabase. No iPhone, só funcionam com o app adicionado à tela de início.

## Falhas, testes e decisões minhas

Se a IA não responder ou atingir o limite gratuito, a frase fica guardada, com opção de reenviar, e todos os itens continuam podendo ser marcados à mão. Se a frase for ambígua, o app pergunta antes de agir. Sem internet, o app abre e mostra o último dia carregado, mas não salva mudanças nesta primeira versão.

Os testes automáticos cobrem a aplicação das ações, o desfazer, a reorganização do dia, o modo “minimum” e o isolamento entre usuários. Antes de entregar cada etapa, faço o teste principal em tela de celular.

Estas decisões são propostas minhas e você pode mudar qualquer uma.

- Login por código enviado ao e-mail, porque um link abriria no Safari e não no app instalado. O Supabase gratuito só deixa pôr o código no e-mail com um SMTP próprio, então usamos o Gmail da Giovanna com uma senha de app. O login com a conta do Google fica pronto, mas só aparece se for configurado
- A frase pode ser dita em português, inglês ou misturando os dois. O app responde em inglês e os títulos das tarefas ficam no idioma em que foram ditos
- A quantidade de medalhas começa pequena, por categoria, e cresce depois (o Yanny anuncia 235)
- Coaches dão apoio de organização, sem orientação médica, alimentar ou financeira
- O plano gratuito do Gemini permite à Google usar o que você envia para melhorar os produtos dela, então evite dados delicados
- O mascote é a mariposa da lua, escolhida em 27/12/2026 depois de ver as duas opções no app. O nome dela é Lumi, e o app se chama Mothly

A etapa 1 é a prioridade para o começo de janeiro. As outras vêm em seguida, sem data fixada.
