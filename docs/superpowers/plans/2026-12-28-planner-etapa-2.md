# Mothly, Etapa 2 (organização) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (ou superpowers:subagent-driven-development) to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Status:** aprovado pela Giovanna em 28/12/2026. Entregas A, B e C publicadas e conferidas por ela no iPhone em 28/12. Entrega D escrita e testada em 28/12, falta rodar o SQL, configurar as chaves, publicar e conferir. O que mudou em relação a este plano está no estado-atual.

**Goal:** a semana, as notas, as metas, os livros e os lembretes passam a funcionar no Mothly, e uma frase alcança também os blocos.

**Architecture:** continua a SPA em React com Supabase e RLS. Tudo o que uma frase muda vira `Change` e passa por `apply_changes`, o que mantém o Undo. Os lembretes saem de uma tarefa agendada no Supabase, que chama uma função na Vercel, e a chave secreta do banco não vai para a Vercel.

**Tech Stack:** a da etapa 1, mais `ical.js` (arquivos .ics), `web-push` (só no servidor), `pg_cron`, `pg_net` e Vault no Supabase.

**Spec:** `docs/superpowers/specs/2026-12-27-planner-design.md` e `docs/estado-atual.md`. Onde divergirem, vale o estado-atual.

## Global Constraints

- Interface em inglês. Frases em português, inglês ou misturadas. Títulos no idioma falado.
- Nada de marcas vermelhas, sequências zeradas ou texto que culpe a pessoa.
- Não copiar nome, mascote, ilustrações nem textos do Yanny.
- Botões em vidro (`--glow`), ícones discretos, a Lumi em um lugar por tela.
- Datas `YYYY-MM-DD` e horas `HH:mm` no fuso do aparelho. Nunca derivar a data de `toISOString()`.
- Toda tabela nova tem `user_id`, RLS "own rows" e entra em `tests/rls.test.ts`.
- O ciclo fica só no aparelho. Não vai para o banco, para a IA nem para os lembretes.
- Só planos gratuitos. `SUPABASE_SECRET_KEY` nunca vai para a Vercel.
- **Git é da Giovanna.** Ninguém faz commit, push, merge ou troca de branch por ela. O código é entregue na pasta, com os comandos para ela rodar.
- Cada push no `main` publica sozinho. Por isso a migração é rodada **antes** do push, e precisa funcionar também com a versão que já está no ar.
- O repositório é público, por escolha dela. Nada de chaves, dados pessoais ou prints do Yanny no git.
- Alvo principal: iPhone, com o app instalado. Conferir também 390 px, 960 px e 1500 px.

## Review Focus

1. App antigo ainda em cache recebe uma ação que não conhece: a API só devolve ações novas a quem as aceita (Task 2).
2. Repetir a mesma frase por engano, ou corrigir "na verdade foram 10", não deixa as páginas erradas (Task 2).
3. Compromisso mensal no dia 31 e aniversário em 29 de fevereiro caem no último dia do mês (Task 3).
4. Importar o mesmo .ics duas vezes não duplica nada (Task 5).
5. Lembrete de remédio chega mesmo que o app não tenha sido aberto naquele dia (Task 10).

## Decisões propostas

1. **Leitura:** "li 20 páginas" soma 20 no Reading. Se houver uma tarefa de leitura no dia, ela também é marcada. O Undo desfaz os dois.
2. **Mesma mecânica para passos e listas:** "andei 5 mil passos" e "põe leite na lista" também passam a funcionar.
3. **Repetições:** aparecem na semana sem ocupar o banco, e só viram tarefa quando o dia começa ou quando são editadas.
4. **Lembretes com o nome (escolha dela em 28/12):** a tela bloqueada mostra o nome e a hora, como "Remédio da manhã, 08:00". Uma chave em Me esconde os nomes.
5. **Rotinas (pedido dela em 28/12):** cada uma tem seus dias da semana, aparece nos dias à frente e pode ser mudada, adiada ou tirada de um dia antes de ele começar. No app o nome é Routines, não Every day.
6. **Livros sem capa da internet:** lombadas coloridas com o título, no estilo do app.
7. **Sem internet:** continua como está na spec. O app abre e mostra o último dia, mas não salva. Ela disse em 28/12 que não precisa guardar mudanças para enviar depois.
8. **Coaches** continuam na etapa 3. Os prints deles ficam guardados para lá.

## Entregas

Cada uma termina com o app publicado e testado no iPhone.

| Entrega | Tasks | Migração |
| --- | --- | --- |
| A. Celular e frase nos blocos | 1 e 2 | `003_phrase.sql` |
| B. My week | 3, 4 e 5 | `004_calendar.sql` |
| C. Notes, Goals e livros | 6, 7 e 8 | `005_notes_goals_books.sql` |
| D. Remédios, lembretes, passos e ciclo | 9, 10, 11 e 12 | `006_reminders.sql` |

**Fim de toda entrega:** `npx vitest run` e `npm run build` passam; ela roda a migração no SQL Editor; ela faz commit e push; conferir o deploy; roteiro curto no iPhone; atualizar `docs/estado-atual.md`.

---

## Entrega A

### Task 1: Day rings, topo e modo avião no iPhone

**Causa dos anéis:** o `<svg>` de `DayRings` não tem largura. O Chrome usa a coluna de 146 px, e o Safari usa 300 px, então o desenho cobre a legenda. No mesmo print, o texto rola por baixo do relógio do iPhone.

**Causa da tela vazia sem internet:** reproduzida em uma cópia do app. Quando o login guardado já venceu e o celular ainda diz que tem conexão, `useSession` espera a renovação e a tela fica vazia por mais de 7 segundos (menos de 40). Nos outros três casos testados, o último dia aparece logo.

**Files:** Modify `src/theme.css`, `src/App.tsx`, `src/data/useSession.ts`; Test `src/theme.test.ts`, `src/data/useSession.test.tsx`

- [ ] Teste `drawings have a width of their own`: em `theme.css`, `.rings svg`, `.walk-ring svg` e `.dial svg` têm `width: 100%` e `height: auto`
- [ ] Ver falhar; aplicar nos três, porque passos e sono têm a mesma falta
- [ ] Faixa fixa no topo, com altura `env(safe-area-inset-top)`, fundo do tema e desfoque, para nada aparecer atrás do relógio
- [ ] Teste `opens as the last person while the session is being renewed`: com `onLine` verdadeiro e `getSession` sem resposta, `useSession` já devolve quem usou por último. Depois de sair, continua pedindo login
- [ ] Ver falhar; começar sempre por `last-user`, e corrigir quando a resposta chegar
- [ ] Repetir os quatro casos sem internet: login válido ou vencido, com o celular avisando ou não da falta de conexão
- [ ] Conferir no WebKit do Playwright, se ele puder ser instalado. Se não, a confirmação é no iPhone dela
- [ ] Testes passam

### Task 2: A frase alcança leitura, passos e listas

**Files:** Create `supabase/migrations/003_phrase.sql`; Modify `src/core/{types,apply,landed}.ts`, `src/data/{day,useBlocks,interpret}.ts`, `src/screens/Today.tsx`, `src/components/TellMeYourDay.tsx`, `api/{_schema,_prompt}.ts`; Test ao lado, `tests/{db,interpret,phrases.live}.test.ts`

**Interfaces:** Produces
```ts
// Extras e ListItem saem de src/data/blocks.ts para src/core/types.ts
interface DayState { date: string; tasks: Task[]; log: DayLog; extras: Extras }
type Change = ... | { table: 'day_extras'; before: Extras; after: Extras }
                  | { table: 'list_items'; before: ListItem | null; after: ListItem | null }
type Action = ... | { type: 'add_pages'; pages: number }        // negativo corrige
                  | { type: 'log_steps'; steps: number }        // total do dia
                  | { type: 'add_item'; list: string; title: string }
```
`useDay` passa a ser o único dono dos extras do dia. `useBlocks.days` guarda só os outros dias, e `useBlocks.reloadItems()` atualiza as listas depois de uma frase ou de um Undo. Em `apply_changes`, `pages` e `steps` mudam pela diferença, como a água, e os outros campos só se mudaram.

- [ ] Testes de `apply`: `pages add up` (12 + 20 = 32); `pages never below 0`; `undo takes back only those pages` (mais 5 à mão depois, sobram as 5); `undo removes the list item`
- [ ] Testes do banco: `apply_changes adds pages by difference`; `the call the published app makes still works`
- [ ] Testes da API: `new actions are dropped when the request has no extras` (é assim que se reconhece o app antigo); `pages above 5000 are dropped`
- [ ] Teste da tela: `li 20 páginas` mostra "Reading, 20 pages today" com Undo, e o bloco muda junto
- [ ] Ver falhar; implementar. A requisição leva `extras: { pages, steps }` e `lists: string[]`
- [ ] Prompt: páginas lidas são sempre `add_pages`, e também `complete_task` se houver tarefa de leitura aberta; "na verdade foram 10" devolve a diferença; "li até a página 80" sem quantidade vira pergunta; leitura, passos ou lista de outro dia vira pergunta
- [ ] Prompt: hora de dormir sem manhã ou noite é a da noite ("dormir 10:30" é 22:30). No print, "Dormir" ficou em 10:30
- [ ] Incluir em `phrases.live.test.ts`: "li 20 páginas", "andei 5 mil passos", "põe leite na lista", "dormir às 10 e meia". Ela roda `npm run test:ai`
- [ ] Testes passam; fechar a entrega A

---

## Entrega B

**Referência (prints de 28/12):** etiquetas coloridas das áreas no alto; semana de segunda a domingo com horas à esquerda; dia de hoje com o número em rosa e a coluna levemente iluminada; compromissos em blocos translúcidos da cor da área, com um filete claro à esquerda, título e hora; os dias do ciclo como mais uma etiqueta. O Mothly segue essa organização com o próprio vidro, cores e textos.

### Task 3: Banco e regras do calendário

**Files:** Create `supabase/migrations/004_calendar.sql`, `src/core/series.ts`, `src/data/calendar.ts`; Modify `src/core/types.ts`, `src/data/day.ts`; Test `src/core/series.test.ts`, `tests/{db,rls}.test.ts`

**Interfaces:** Produces
```ts
const LIFE = ['study','work','family','sport','home','me'] as const   // a cor de cada área
interface Series { id: string; title: string; time: string | null; durationMin: number; kind: Task['kind'];
  life: Life | null; every: 'week' | 'month' | 'year'; weekdays: number[]; // 1 = segunda
  startsOn: string; endsOn: string | null; birthday: boolean }
interface Task { ...; life: Life | null; seriesId: string | null; sourceUid: string | null }
occursOn(series: Series, date: string): boolean
loadRange(from: string, to: string): Promise<{ tasks: Task[]; series: Series[]; skips: { seriesId: string; date: string }[] }>
daysOf(range, from: string, to: string): { date: string; tasks: Task[]; ahead: Series[] }[]
```
Banco: tabelas `series` e `series_skips(series_id, date)`; em `tasks`, `life`, `series_id`, `source_uid`, `unique(user_id, series_id, date)` e `unique(user_id, source_uid, date)`. `ensure_day` copia também as repetições do dia. Apagar ou mover uma ocorrência grava um `series_skips`.

- [ ] Testes: `weekly on Monday and Wednesday`; `the 31st falls on the last day of a short month`; `29 February falls on the 28th`; `nothing before it starts or after it ends`
- [ ] Teste de paridade no PGlite: `ensure_day` e `occursOn` concordam em todos os dias de 2027 e 2028
- [ ] Testes do banco: `a removed occurrence does not come back`; `a moved occurrence leaves its old day`; isolamento das duas tabelas
- [ ] Ver falhar; implementar; testes passam

### Task 4: Telas da semana e do mês

**Files:** Create `src/screens/Week.tsx`, `src/components/{WeekGrid,MonthGrid,LifePicker,RepeatFields}.tsx`; Modify `src/App.tsx`, `src/components/TaskSheet.tsx`, `src/theme.css`; Test ao lado

**Interfaces:** Consumes `loadRange`, `daysOf`, `saveChanges`.

- [ ] Semana: sete colunas com horas no computador; no celular, uma lista por dia com a semana no topo. Mês: pontos coloridos por área, e tocar abre o dia embaixo
- [ ] Etiquetas das áreas no alto. Tocar em uma esconde ou mostra o que é dela. Metas têm cor própria. A etiqueta Cycle pinta os dias a partir do que está no aparelho, e só aparece para quem preencheu o bloco
- [ ] `TaskSheet` ganha área, "Repeats" (Never, Every week, Every month, Every year) e "Birthday". Ao editar uma repetição, pergunta "Only this one" ou "This and the next ones"
- [ ] Testes: `week and month switch and keep the date`; `birthday shows every year`; `changing only one keeps the others`; `an empty week invites, never scolds`; `offline shows a message and does not save`; `two things at the same time sit side by side`; `the cycle layer asks nothing of the server`
- [ ] Ver falhar; implementar; testes passam

### Task 5: Importar .ics

**Files:** Create `src/core/ics.ts`, `src/components/ImportSheet.tsx`; Test `src/core/ics.test.ts`

**Interfaces:** Produces `readIcs(text: string, from: string, to: string): { tasks: Task[]; left: number }`, com `ical.js` carregado só ao abrir a folha.

Regras: hoje até doze meses à frente; no máximo 1000 itens; horários convertidos para o fuso do aparelho; dia inteiro fica sem hora; tudo entra como fixo.

- [ ] Testes: `a UTC time lands at the right São Paulo time`; `weekly classes with a cancelled date`; `an all-day event has no time`; `the same file twice changes nothing`; `a broken file explains itself`
- [ ] Ver falhar; implementar com prévia ("32 events, 2 left out") e Undo depois de importar
- [ ] Testes passam; fechar a entrega B

---

## Entrega C

**Referência (prints de 28/12):** Notes é uma lista de itens com círculo para marcar, separados em pastas. No alto, "All", "Recent" e uma etiqueta por pasta, com a contagem; embaixo, um cartão por pasta. "New note" abre uma folha com título, microfone, detalhes, escolha da pasta e nova pasta.

### Task 6: Notes

**Files:** Create `supabase/migrations/005_notes_goals_books.sql`, `src/screens/Notes.tsx`, `src/components/NoteSheet.tsx`; Modify `src/blocks/Lists.tsx`, `src/data/{blocks,useBlocks}.ts`, `src/core/types.ts`, `src/App.tsx`; Test ao lado

**Interfaces:** Uma nota é um item de lista com detalhes, e as pastas são as listas que já existem. `ListItem` ganha `details: string` e `updatedAt: string`. `saveItem(item, seen: string)` recusa quando `updatedAt` mudou em outro aparelho. O que ela já tem em My lists aparece em Notes sem mudança.

- [ ] Testes: `All groups by folder with counts`; `Recent shows the latest first`; `ticking here ticks it in My lists too`; `New note keeps the folder being seen`; `speaking fills the title`; `a note changed elsewhere keeps both versions`; `closing with text asks before losing it`; `delete offers Undo`
- [ ] Ver falhar; implementar, com o botão New note em vidro
- [ ] Testes passam

### Task 7: Goals

**Files:** Create `src/screens/Goals.tsx`; Modify `src/blocks/Goals.tsx`, `src/data/blocks.ts`, `src/core/types.ts`; Test ao lado

**Interfaces:** `Goal` ganha `year: number`, `step: string`, `doneOn: string | null`; `Task` ganha `goalId: string | null`. As metas que já existem ficam com o ano de 2027.

- [ ] Cada meta mostra o motivo, o plano "If… then…", o passo pequeno e quantos passos já foram dados
- [ ] Testes: `Put it in my day adds the step once a day`; `ticking the step counts for the goal`; `Undo takes the step back`; `a reached goal stays in the year`; `deleting a goal keeps the tasks already done`
- [ ] Ver falhar; implementar; testes passam

### Task 8: Estante de livros

**Files:** Create `src/components/Shelf.tsx`, `src/data/books.ts`; Modify `src/blocks/Reading.tsx`, `src/core/{types,apply,landed}.ts`, `api/{_schema,_prompt}.ts`; Test ao lado

**Interfaces:** Produces `Book { id; title; author; pages: number | null; page: number; shelf: 'want' | 'reading' | 'finished'; finishedOn: string | null }`; `Change` ganha `{ table: 'books'; before: Book; after: Book }`, com `page` pela diferença; `Action` ganha `{ type: 'reach_page'; page: number }`.

- [ ] Páginas somadas avançam o livro em leitura quando há só um. Com dois, a frase pergunta qual. Com nenhum, só o total do dia muda
- [ ] "Li até a página 80" passa a funcionar e soma a diferença no dia
- [ ] Testes: `20 pages move the only open book`; `two open books ask which one`; `undo brings the book back too`; `the last page offers Finished, never forces it`; `a page before the current one asks`
- [ ] Ver falhar; implementar; testes passam; fechar a entrega C

---

## Entrega D

### Task 9: Remédios e suplementos ligados às refeições

**Files:** Create `supabase/migrations/006_reminders.sql`; Modify `src/components/RoutineEditor.tsx`, `src/screens/Me.tsx`, `src/core/blocks.ts`, `src/data/day.ts`; Test ao lado

**Interfaces:** `Settings.meals: { breakfast; lunch; dinner; bed }` em `HH:mm`; `Routine` ganha `anchor: keyof Settings['meals'] | null` e `remindMin: number | null`; `Task` ganha `remindMin: number | null`.

- [ ] Em "When", a rotina ganha "With a meal or at bedtime". Mudar o horário do almoço muda as rotinas ligadas a ele, a partir de amanhã
- [ ] Testes: `lunch at 13:00 moves what goes with lunch`; `a routine with its own time stays`; `the app never suggests a dose`
- [ ] Ver falhar; implementar; testes passam

### Task 10: Lembretes por notificação

**Files:** Create `api/push.ts`, `public/push-sw.js`, `src/data/push.ts`, `src/components/Reminders.tsx`; Modify `supabase/migrations/006_reminders.sql`, `vite.config.ts` (`workbox.importScripts`), `.env.example`, `README.md`; Test `tests/{push,db,rls}.test.ts`

**Interfaces:** Tabela `push_devices(user_id, endpoint, p256dh, auth, tz, show_names)`; coluna `tasks.reminded_at`. No schema `private`: `open_day(uid, d)`, usada também por `ensure_day`; `claim_reminders()`, que marca e devolve cada aviso uma vez só; `send_reminders()`, chamada pelo `pg_cron` a cada minuto. `POST /api/push`, header `x-push-secret`, corpo `{ endpoint, p256dh, auth, title, body }[]`.

- [ ] A tarefa agendada abre o dia de quem tem aparelho cadastrado, no fuso dele, antes de procurar avisos. Sem isso, a rotina só existiria depois de abrir o app
- [ ] Testes do banco: `a dose at 08:00 is due even when the app was not opened`; `each reminder goes out once`; `done tasks stay quiet`; `more than ten minutes late stays quiet`; `each device uses its own time zone`; `no signed-in person can call the private functions`
- [ ] Testes da API: `401 without the secret`; `only Apple, Google, Mozilla and Windows push addresses`; `an expired device is forgotten`; `names show, and stay hidden when she turns them off`
- [ ] Testes da tela: `asks only after a tap`; `outside the installed app, explains how to install`; `blocked shows where to allow it`
- [ ] Ver falhar; implementar
- [ ] Guia para ela: gerar as chaves no computador; digitar `VITE_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` e `PUSH_SECRET` na Vercel; ligar `pg_cron` e `pg_net` no Supabase; guardar o mesmo `PUSH_SECRET` no Vault. Nada disso passa pelo chat
- [ ] Testes passam; um aviso real chega ao iPhone com a tela bloqueada

### Task 11: Passos pelo atalho do iPhone

**Files:** Create `src/components/StepsShortcut.tsx`; Modify `supabase/migrations/006_reminders.sql`, `src/blocks/Steps.tsx`; Test ao lado, `tests/db.test.ts`

**Interfaces:** Tabela `step_tokens(user_id, token_hash)`; `log_steps(token text, d date, n int)`, a única função aberta a quem não fez login. O código tem 32 bytes aleatórios, aparece uma vez, e o banco guarda só o hash.

- [ ] Testes: `a wrong code changes nothing and says nothing`; `it only writes steps`; `a lower number never replaces a higher one`; `a new code cancels the old one`; `a date more than two days away is refused`
- [ ] Ver falhar; implementar; guia do atalho dentro do app, passo a passo
- [ ] Conferir no iPhone se a automação consegue ler o app Saúde com a tela bloqueada. Se não conseguir, ela roda com o celular em uso

### Task 12: Ciclo e dia mais leve

**Files:** Modify `src/blocks/CycleBlock.tsx`, `src/screens/Today.tsx`; Test `src/blocks/CycleBlock.test.tsx`

- [ ] Nos dias de menstruação, ou com energia Low, o bloco oferece "Make today lighter", que usa o modo minimum. Só muda depois do toque, com Undo
- [ ] Testes: `offers, never changes by itself`; `not offered twice on a minimum day`; `nothing about the cycle leaves the device` (nenhuma chamada ao banco ou à API leva esses dados)
- [ ] Avisar no bloco que apagar o ícone do app no iPhone apaga também o ciclo
- [ ] Ver falhar; implementar; testes passam; fechar a entrega D e marcar a etapa 2 no estado-atual
