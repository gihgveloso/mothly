# Mothly

Planner pessoal, instalado como app no celular e no computador. Uma frase falada ou digitada, em português ou inglês, organiza o dia, e tudo pode ser desfeito. A interface é em inglês.

O que existe e o que falta está em `docs/estado-atual.md`.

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
| `VITE_VAPID_PUBLIC_KEY` | `npx web-push generate-vapid-keys` | sim |
| `VAPID_PRIVATE_KEY` | o mesmo comando | sim, como Sensitive |
| `PUSH_SECRET` | um texto longo e aleatório, igual ao do Vault do Supabase | sim, como Sensitive |
| `VITE_GOOGLE_SIGNIN` | `true` só se o login com Google estiver ligado no Supabase | opcional |

O `.env.local` nunca vai para o git. A chave do Gemini, a `VAPID_PRIVATE_KEY` e o `PUSH_SECRET` são lidos só pelo servidor. Variável nova na Vercel só vale a partir do próximo deploy.

## Testes

- `npm test` roda tudo. Com o `.env.local` preenchido, inclui o isolamento entre usuárias no projeto real, com duas contas temporárias que são apagadas no fim.
- `npm run test:ai` envia cinco frases ao Gemini de verdade e gasta um pouco da cota gratuita.

## Banco

Os arquivos de `supabase/migrations` criam as tabelas, as regras de acesso e as funções. Rode cada um uma vez, em ordem, no SQL Editor do Supabase. Arquivo novo roda antes do push, porque o push publica.

## Lembretes

A cada minuto, uma tarefa agendada no Supabase procura o que está na hora e chama `/api/push` na Vercel, que envia o aviso ao aparelho. Para ligar em um projeto novo:

1. Gere o par de chaves com `npx web-push generate-vapid-keys` e um segredo com `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
2. Na Vercel, em Settings > Environment Variables, crie `VITE_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` e `PUSH_SECRET`
3. Rode `006_reminders.sql`, que já liga `pg_cron` e `pg_net`
4. No Supabase, em Integrations > Vault, crie `mothly_push_url`, com o endereço publicado seguido de `/api/push`, e `mothly_push_secret`, igual ao `PUSH_SECRET`
5. Publique, abra o app instalado e toque em Me > Turn on reminders em cada aparelho

O endereço precisa abrir sem login da Vercel. Trocar as chaves VAPID desliga todos os aparelhos, que precisam ser ligados de novo.

Se nenhum aviso chegar, isto mostra as últimas respostas: `select id, status_code, error_msg, left(content, 200), created from net._http_response order by created desc limit 5;`. Um 401 com `not_allowed` quer dizer que os dois segredos estão diferentes.

## Roteiro no iPhone

1. No Safari, abra o endereço publicado e use Compartilhar > Adicionar à Tela de Início
2. Abra pelo ícone e entre com o código do e-mail
3. Responda ao questionário e renomeie as rotinas
4. Toque em Speak e diga "tomei meus remédios, dois copos de água e academia às 6"
5. Confira onde cada coisa foi parar e toque em Undo
6. Repita digitando
7. Ligue o modo avião e abra de novo. O último dia aparece, com o aviso de que nada será salvo
