# Estado do projeto em 27/12/2026

Leia também a spec e o plano em `docs/superpowers`. Onde divergirem, vale este arquivo.

## Pronto e testado
- Tasks 1 a 9 da etapa 1, no branch `etapa-1`, sem push e sem deploy.
- Supabase no projeto real: tabelas, funções, isolamento entre usuárias, login por código e SMTP do Gmail na porta 587.
- Visual conferido em celular, tablet e computador. Falta a aprovação final da Giovanna na última versão.

## Falta para fechar a etapa 1
1. `npm run test:ai` no computador da Giovanna (cinco frases no Gemini real). O ambiente do Claude não alcança o Gemini. Em 27/12 as cinco falharam por sobrecarga do `gemini-3.8-flash` (503 e demora). Desde então `GEMINI_MODEL` é uma lista, `gemini-3.5-flash-lite,gemini-3.8-flash`, e o app passa para o próximo quando um falha. Falta rodar de novo.
2. Entrar com o código recebido por e-mail, responder ao questionário e testar a frase principal, digitada e falada, com Undo.
3. Repositório privado no GitHub e projeto na Vercel. Pedir confirmação antes de cada push ou deploy.
4. Variáveis na Vercel: as do README, sem `SUPABASE_SECRET_KEY`.
5. Roteiro do iPhone, no README. O microfone exige https.
6. Trocar o e-mail provisório dos commits (`planner@localhost`) antes do push, se ela quiser.

## Decisões de visual
- Mascote: mariposa da lua, ainda sem nome. Aparece em um lugar por tela, sobre luz clara. A nuvem foi descartada.
- Vidro, gradientes desfocados e fundo quase preto. Letra Outfit, números em Doto. Tema azul em índigo violeta.
- Navegação com ícones em quadradinhos de vidro. O ativo brilha em lilás e rosa, nunca em amarelo. Barra lateral com gradiente bem leve.
- Humor com ícones de clima. Sono em arco de risquinhos com lua (Short, Almost, Good, Long). Anéis de pedrinhas de luz, iguais à que a mariposa segura.
- Linguagem próxima do Yanny, sem copiar nome, mascote, ilustrações nem textos.
- Interface em inglês, frases em português ou inglês. Rotinas livres; remédios com "Never move or skip it".

## Como trabalhar aqui
- Originais das imagens em `assets-src` (fora do git), recortadas em `src/art` como webp. Prompts em `docs/assets`.
- Os humores e o sono da mariposa ficaram em `assets-src/mariposa` e podem servir aos coaches.
- `npm test` usa o Supabase real se houver `.env.local` e apaga as contas temporárias no fim.
- `node_modules` na pasta é do Windows. Um ambiente Linux deve trabalhar em um clone e trazer os commits com `git pull --ff-only`.

## Depois
Etapa 2 (My week, Notes, Goals, lembretes, livros, passos, suplementos, ciclo) precisa de plano próprio antes do código. Há prints do Yanny web de My week, Notes e Coaches só na conversa anterior, então a Giovanna reenvia.
