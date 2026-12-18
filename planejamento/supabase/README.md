# Decks da Comunidade & Auth — ligar o Supabase (passo a passo)

O site funciona **sem backend** (modo localStorage, com e-mail verificado simulado por código marcado como **SIMULAÇÃO**). Para usar o Supabase Auth + banco + Storage de verdade, siga os passos abaixo. **Nenhuma chave real fica neste repositório**; `docs/js/config.js` continua com `SUPABASE_URL` e `SUPABASE_ANON_KEY` vazios até você preencher.

O front fala com o Supabase **sem biblioteca** (apenas `fetch`):
- `docs/js/auth.js` → `/auth/v1` (signup, login, refresh, logout, resend, Google OAuth) e `/storage/v1` (avatar).
- `docs/js/decks-store.js` → `/rest/v1` (decks, deck_cards, ratings, profiles, RPC `increment_deck_use` e `meta_stats`).
- Regras novas: para **postar** deck e para **avaliar** deck é obrigatório (a) estar logado, (b) e-mail verificado, (c) perfil completo (nome de exibição + foto), (d) todos os campos do deck. O cliente mostra um checklist do que falta e o servidor reforça tudo via RLS/CHECKs.

## 1) Banco de dados, RLS e Storage

1. Crie o projeto no [Supabase](https://supabase.com) e abra **SQL Editor → New query**.
2. Cole todo o conteúdo de [`schema.sql`](./schema.sql) e clique em **Run**. O script é idempotente (pode rodar de novo).
   Ele cria/atualiza:
   - `profiles` (`id = auth.users.id`, `display_name`, `avatar_url`, `created_at`) + trigger `on_auth_user_created` que cria o perfil no cadastro;
   - `decks`, `deck_cards`, `ratings` (`unique (deck_id, user_id)`; o autor não avalia o próprio deck);
   - bucket de Storage **`avatars`** (público para leitura, escrita só em `<uid>/...`, limite 2 MB, mime `image/jpeg`, `image/png`, `image/webp`) e policies em `storage.objects`;
   - policies RLS: leitura pública de `decks`, `deck_cards`, `ratings` e de `profiles` (só `display_name` e `avatar_url`); INSERT/UPDATE/DELETE apenas do dono; INSERT em `decks`, `deck_cards` e `ratings` só com **e-mail confirmado** (`auth.users.email_confirmed_at is not null` ou claim `auth.jwt()->>'email_confirmed_at'`) **e** perfil completo (`display_name` 2–60 e `avatar_url` preenchido);
   - CHECKs de tamanho (nome 3–60, estratégia 1–180, resultados ≤120, carta ≤80) e nota 1–5; trigger que exige a soma das cartas igual ao formato (20/50);
   - `meta_stats()` (RPC) e `meta_stats_view`, restritas ao e-mail admin da tabela `public.admins` (padrão `admin@joano.com.br`). Para trocar, rode: `insert into public.admins(email) values ('seu@email.com');` e ajuste `ADMIN_EMAILS` em `docs/js/config.js`.
   - Se o projeto já tinha a versão antiga do schema (`nome_exibicao`/`owner_email`/`user_email`), o script remove essas tabelas antigas antes de recriar (não rode em dados de produção).
3. Em **Storage → Buckets**, confira se o bucket `avatars` aparece como **Public** (o script já cria). Não crie policies manuais por cima.

## 2) Authentication → URL Configuration

Em **Authentication → URL Configuration**:

- **Site URL**: `https://joano.com.br`
- **Redirect URLs** (adicione as duas; são as URLs usadas pelo login Google e pelo link de confirmação de e-mail):
  - `https://joano.com.br/entrar.html`
  - `https://joano.com.br/conta.html`
  - recomendadas também: `https://joano.com.br/decks.html` (login Google pelo gate de Decks) e `https://joano.com.br/**` (wildcard para o restante do site).
- Para testar em localhost, adicione temporariamente `http://127.0.0.1:8795/entrar.html`, `http://127.0.0.1:8795/conta.html` e `http://127.0.0.1:8795/decks.html` (e as mesmas origens no Google Cloud Console).
- **Flow Type**: use **Implicit** (ou deixe o padrão; o front não usa PKCE com biblioteca e lê os tokens do hash da URL redirecionada).

## 3) Providers → Email

Em **Authentication → Providers → Email**:

- **Enable Email provider**: ON
- **Confirm email**: ON (obrigatório para a regra de e-mail verificado; o cadastro fica pendente até clicar no link)
- **Secure password change**: ON
- **Minimum password length**: `8`
- **Leaked password protection**: ON (verifica a senha contra listas de vazamentos)

## 4) Providers → Google (OAuth)

1. **Authentication → Providers → Google**: ative e cole **Client ID** e **Client Secret** de um OAuth Client no Google Cloud Console.
2. No Google Cloud Console → **APIs & Services → Credentials → OAuth 2.0 Client (Web)**:
   - **Authorized JavaScript origins**: `https://joano.com.br` (e `http://127.0.0.1:8795` para testes locais).
   - **Authorized redirect URIs**: `https://SEU-PROJETO.supabase.co/auth/v1/callback`.
3. No front, o login Google do Supabase usa `GET /auth/v1/authorize?provider=google&redirect_to=<url>`. O botão do gate de Decks, de `entrar.html` e de `conta.html` redireciona para lá quando `SUPABASE_URL`/`SUPABASE_ANON_KEY` estão preenchidos.

## 5) SMTP externo (e-mails de confirmação/recuperação)

O SMTP padrão do Supabase tem limite baixo e não é confiável para produção. Em **Project Settings → Authentication → SMTP Settings** (ou **Authentication → Settings → SMTP**), ative **Enable Custom SMTP** e preencha host, porta (465/587), usuário, senha e remetente (`no-reply@joano.com.br`, nome `Joano TCG`). Configure SPF/DKIM do domínio no provedor de e-mail. Em **Email Templates**, ajuste o template **Confirm signup** com o link `{{ .ConfirmationURL }}`.

## 6) Rate limits

Em **Authentication → Rate Limits** (Rate Limits / Abuse protection):
- Aumente os limites de e-mail (confirmação/reenvio) apenas o necessário; mantenha limites baixos para senha e OTP.
- Sugestão inicial: e-mails por hora ~30–50; signups por hora ~30; token refresh ~150 por hora por IP; verificação de token ~30.
- O front já bloqueia 5 tentativas erradas de senha por 30 s no modo local; no Supabase valem os limites do servidor.

## 7) CAPTCHA (Cloudflare Turnstile)

Em **Authentication → Attack Protection / Bot & Abuse Protection**:
1. Crie um widget **Turnstile** no painel da Cloudflare com o domínio `joano.com.br` (e `127.0.0.1` para testes).
2. Ative **Enable CAPTCHA protection** no Supabase, escolha **Turnstile** e cole o **Secret Key**.
3. O front **ainda não envia o token do widget** (`captchaToken` em signup/login/resend). Se ativar CAPTCHA no Supabase, os endpoints `/auth/v1/signup`, `/auth/v1/token` e `/auth/v1/resend` vão exigir o token: será preciso adicionar o widget Turnstile nos formulários e enviar o token no corpo/header. Enquanto isso, deixe o CAPTCHA desativado ou use apenas rate limits.

## 8) Ligar o front

Edite `docs/js/config.js`:

```js
window.ADMIN_EMAILS = ['admin@joano.com.br'];
window.SUPABASE_URL = 'https://SEU-PROJETO.supabase.co';
window.SUPABASE_ANON_KEY = 'SUA_CHAVE_ANON_PUBLICA'; // NUNCA use service_role no frontend
```

Com as duas chaves preenchidas, o modo Supabase é ativado automaticamente (Auth + Storage + REST) e o modo localStorage deixa de ser usado. Para voltar ao modo local (fallback), basta deixar as duas strings vazias — nesse modo o e-mail verificado é **simulado** por um código de 6 dígitos mostrado na tela, marcado como **SIMULAÇÃO**.

Depois rode `python3 -I tools/build_site.py` (deve imprimir `ok 115`) e publique `docs/`.

## Observações

- `decks.html` mantém JSON-LD e é indexável; `deck.html` e `decks-meta.html` são `noindex`; `decks.html#deck=ID` recebe `noindex` via JS.
- O Painel do Meta é bloqueado no front para quem não está em `ADMIN_EMAILS` e, no Supabase, a RPC `meta_stats()` recusa qualquer chamada que não seja do e-mail admin cadastrado em `public.admins`.
- Limite local de 5 decks/dia e trava de deck duplicado ficam no adaptador localStorage; no Supabase o limite diário pode ser adicionado por trigger/Edge Function se necessário.
- Upload de foto: o front valida tipo (JPEG/PNG/WebP) e tamanho (≤2 MB), redimensiona no canvas para 256×256 e envia para `avatars/<uid>/avatar.webp` (ou `.jpg` se o navegador não suportar WebP); em seguida grava `avatar_url` no profile.
