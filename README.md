# Mothly

Planner pessoal, instalado como app no celular e no computador. Uma frase falada ou digitada, em português ou inglês, organiza o dia, e tudo pode ser desfeito. A interface é em inglês.

O que existe e o que falta está em `docs/superpowers/plans/2026-12-27-planner-etapa-1.md`.

## Rodar no computador

Precisa do Node 22.12 ou mais novo.

1. `npm install`
2. Copie `.env.example` para `.env.local` e preencha
3. `npm run dev` e abra http://localhost:5173

O microfone funciona em `localhost` ou em um endereço `https`. Pelo celular, use o endereço publicado.

## Variáveis

| Variável | Onde pegar | Vai para a Vercel |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Supabase > Project Settings > Data API | sim |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Supabase > Project Settings > API Keys | sim |
| `SUPABASE_SECRET_KEY` | Supabase > Project Settings > API Keys | **não**, só para os testes |
| `GEMINI_API_KEY` | Google AI Studio > API keys | sim |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite,gemini-3.8-flash` | sim |
| `ALLOWED_EMAILS` | e-mails que podem usar a IA, separados por vírgula | sim |
| `VITE_GOOGLE_SIGNIN` | `true` só se o login com Google estiver ligado no Supabase | opcional |

O `.env.local` nunca vai para o git. A chave do Gemini é lida só pelo servidor.

## Testes

- `npm test` roda tudo. Com o `.env.local` preenchido, inclui o isolamento entre usuárias no projeto real, com duas contas temporárias que são apagadas no fim.
- `npm run test:ai` envia cinco frases ao Gemini de verdade e gasta um pouco da cota gratuita.

## Banco

Os arquivos de `supabase/migrations` criam as tabelas, as regras de acesso e as funções. Rode cada um uma vez, em ordem, no SQL Editor do Supabase. Arquivo novo roda antes do push, porque o push publica.

## Roteiro no iPhone

1. No Safari, abra o endereço publicado e use Compartilhar > Adicionar à Tela de Início
2. Abra pelo ícone e entre com o código do e-mail
3. Responda ao questionário e renomeie as rotinas
4. Toque em Speak e diga "tomei meus remédios, dois copos de água e academia às 6"
5. Confira onde cada coisa foi parar e toque em Undo
6. Repita digitando
7. Ligue o modo avião e abra de novo. O último dia aparece, com o aviso de que nada será salvo
