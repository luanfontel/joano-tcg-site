-- ============================================================================
-- Joano TCG — Decks da Comunidade + Perfis + Avatares (Supabase/PostgreSQL)
-- ----------------------------------------------------------------------------
-- Como usar: cole este arquivo inteiro no SQL Editor do Supabase e execute.
-- É idempotente: rodar de novo não duplica tabelas, políticas, funções,
-- bucket nem triggers. Nenhuma chave real fica neste arquivo.
--
-- Regras de negócio aplicadas no servidor (RLS + CHECKs + triggers):
--   * Leitura pública: decks, deck_cards, ratings e profiles (somente
--     display_name e avatar_url ficam expostos; não guardamos e-mail no perfil).
--   * Escrita (INSERT/UPDATE/DELETE): somente o dono autenticado.
--   * Para POSTAR deck ou AVALIAR deck o usuário precisa:
--       (a) estar logado (auth.uid() preenchido),
--       (b) ter e-mail confirmado (auth.users.email_confirmed_at ou claim do JWT),
--       (c) ter perfil completo: display_name (2–60) e avatar_url preenchidos,
--       (d) preencher todos os campos do deck (CHECKs de tamanho, formato 20/50,
--           nota 1–5, e trigger que fecha a soma das cartas no formato).
--   * 1 avaliação por usuário por deck: unique (deck_id, user_id).
--   * O autor não avalia o próprio deck (verificado na policy por owner_id).
--   * Estatísticas do Painel do Meta: função/view restritas ao e-mail admin.
--   * Bucket Storage 'avatars': leitura pública; escrita só na pasta do uid;
--     limite 2 MB; mime jpeg/png/webp.
--
-- Observação: se o seu projeto já tiver a versão ANTIGA deste schema
-- (profiles.nome_exibicao / decks.owner_email / ratings.user_email), o bloco
-- de migração abaixo remove essas tabelas antigas (não havia dados públicos
-- em produção) para recriar no formato novo.
-- ============================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- 0) Migração da versão antiga (idempotente: só age se a coluna antiga existir)
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'nome_exibicao'
  ) then
    drop table if exists public.ratings cascade;
    drop table if exists public.deck_cards cascade;
    drop table if exists public.decks cascade;
    drop table if exists public.profiles cascade;
  end if;
end $$;

-- ===========================================================================
-- 1) PROFILES (id = auth.users.id)
-- ===========================================================================
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 60),
  avatar_url text not null default '' check (char_length(avatar_url) <= 500),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "profiles_select_public" on public.profiles;
drop policy if exists "profiles_insert_own" on public.profiles;
drop policy if exists "profiles_update_own" on public.profiles;
drop policy if exists "profiles_delete_own" on public.profiles;

create policy "profiles_select_public" on public.profiles
  for select using (true);
create policy "profiles_insert_own" on public.profiles
  for insert with check (auth.uid() = id);
create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);
create policy "profiles_delete_own" on public.profiles
  for delete using (auth.uid() = id);

-- Só as colunas públicas ficam legíveis; escrita apenas das colunas do perfil.
revoke all on table public.profiles from anon, authenticated;
grant select (id, display_name, avatar_url, created_at) on table public.profiles to anon, authenticated;
grant insert (id, display_name, avatar_url) on table public.profiles to authenticated;
grant update (display_name, avatar_url) on table public.profiles to authenticated;
grant delete on table public.profiles to authenticated;

-- ---------------------------------------------------------------------------
-- Trigger: cria o profile automaticamente quando uma conta Auth nasce.
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text;
  v_avatar text;
begin
  v_name := coalesce(
    nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'name'), ''),
    split_part(coalesce(new.email, ''), '@', 1)
  );
  v_avatar := coalesce(
    nullif(btrim(new.raw_user_meta_data ->> 'avatar_url'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'picture'), ''),
    ''
  );

  insert into public.profiles as p (id, display_name, avatar_url)
  values (new.id, left(v_name, 60), left(v_avatar, 500))
  on conflict (id) do update
    set display_name = coalesce(nullif(btrim(p.display_name), ''), excluded.display_name),
        avatar_url = coalesce(nullif(btrim(p.avatar_url), ''), excluded.avatar_url);

  return new;
end;
$$;

revoke all on function public.handle_new_user() from public;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ===========================================================================
-- 2) HELPERS DE PERMISSÃO (usados pelas policies)
-- ===========================================================================
-- (b) E-mail confirmado: confere auth.users.email_confirmed_at OU claim do JWT.
create or replace function public.email_confirmado()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    exists (
      select 1 from auth.users u
      where u.id = auth.uid() and u.email_confirmed_at is not null
    )
    or nullif(btrim(coalesce(auth.jwt() ->> 'email_confirmed_at', '')), '') is not null;
$$;

-- (c) Perfil completo: display_name (2–60 caracteres) e avatar_url preenchidos.
create or replace function public.perfil_completo(p_uid uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = p_uid
      and char_length(btrim(p.display_name)) between 2 and 60
      and char_length(btrim(p.avatar_url)) > 0
  );
$$;

-- (a)+(b)+(c): pode publicar deck / avaliar.
create or replace function public.pode_publicar()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null
     and public.email_confirmado()
     and public.perfil_completo(auth.uid());
$$;

revoke all on function public.email_confirmado() from public;
revoke all on function public.perfil_completo(uuid) from public;
revoke all on function public.pode_publicar() from public;
grant execute on function public.email_confirmado() to anon, authenticated;
grant execute on function public.perfil_completo(uuid) to anon, authenticated;
grant execute on function public.pode_publicar() to anon, authenticated;

-- ===========================================================================
-- 3) DECKS (todos públicos para leitura)
-- ===========================================================================
create table if not exists public.decks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  nome text not null check (char_length(nome) between 3 and 60),
  estrategia text not null check (char_length(estrategia) between 1 and 180),
  resultados text not null default '' check (char_length(resultados) <= 120),
  formato int not null check (formato in (20, 50)),
  nota_autor int not null check (nota_autor between 1 and 5),
  capa text not null default '' check (char_length(capa) <= 80),
  usos int not null default 0 check (usos >= 0),
  exemplo boolean not null default false,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create index if not exists decks_criado_em_idx on public.decks (criado_em desc);
create index if not exists decks_owner_id_idx on public.decks (owner_id);

alter table public.decks enable row level security;

drop policy if exists "decks_select_public" on public.decks;
drop policy if exists "decks_insert_owner" on public.decks;
drop policy if exists "decks_update_owner" on public.decks;
drop policy if exists "decks_delete_owner" on public.decks;

create policy "decks_select_public" on public.decks
  for select using (true);
create policy "decks_insert_owner" on public.decks
  for insert with check (auth.uid() = owner_id and public.pode_publicar());
create policy "decks_update_owner" on public.decks
  for update using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id and public.pode_publicar());
create policy "decks_delete_owner" on public.decks
  for delete using (auth.uid() = owner_id);

revoke all on table public.decks from anon, authenticated;
grant select on table public.decks to anon, authenticated;
-- owner_id (default auth.uid()), usos e exemplo não podem ser forjados pelo cliente.
grant insert (nome, estrategia, resultados, formato, nota_autor, capa) on table public.decks to authenticated;
grant update (nome, estrategia, resultados, formato, nota_autor, capa) on table public.decks to authenticated;
grant delete on table public.decks to authenticated;

-- ===========================================================================
-- 4) DECK_CARDS
-- ===========================================================================
create table if not exists public.deck_cards (
  id bigserial primary key,
  deck_id uuid not null references public.decks(id) on delete cascade,
  arquivo text not null check (char_length(arquivo) between 1 and 80),
  qtd int not null check (qtd between 1 and 3),
  unique (deck_id, arquivo)
);

create index if not exists deck_cards_deck_id_idx on public.deck_cards (deck_id);

alter table public.deck_cards enable row level security;

drop policy if exists "deck_cards_select_public" on public.deck_cards;
drop policy if exists "deck_cards_insert_owner" on public.deck_cards;
drop policy if exists "deck_cards_update_owner" on public.deck_cards;
drop policy if exists "deck_cards_delete_owner" on public.deck_cards;

create policy "deck_cards_select_public" on public.deck_cards
  for select using (true);
create policy "deck_cards_insert_owner" on public.deck_cards
  for insert with check (
    exists (select 1 from public.decks d where d.id = deck_id and d.owner_id = auth.uid())
    and public.pode_publicar()
  );
create policy "deck_cards_update_owner" on public.deck_cards
  for update using (exists (select 1 from public.decks d where d.id = deck_id and d.owner_id = auth.uid()))
  with check (
    exists (select 1 from public.decks d where d.id = deck_id and d.owner_id = auth.uid())
    and public.pode_publicar()
  );
create policy "deck_cards_delete_owner" on public.deck_cards
  for delete using (exists (select 1 from public.decks d where d.id = deck_id and d.owner_id = auth.uid()));

revoke all on table public.deck_cards from anon, authenticated;
grant select on table public.deck_cards to anon, authenticated;
grant insert (deck_id, arquivo, qtd) on table public.deck_cards to authenticated;
grant update (arquivo, qtd) on table public.deck_cards to authenticated;
grant delete on table public.deck_cards to authenticated;

-- Trigger: a soma das cartas precisa fechar exatamente o formato do deck (20/50).
-- É adiado para o fim da transação, então o INSERT em lote das cartas funciona.
create or replace function public.validar_total_deck_cartas()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_deck uuid;
  v_total int;
  v_formato int;
begin
  if tg_op = 'DELETE' then
    v_deck := old.deck_id;
  else
    v_deck := new.deck_id;
  end if;

  select formato into v_formato from public.decks where id = v_deck;
  if v_formato is null then
    return null; -- deck apagado em cascata
  end if;

  select coalesce(sum(qtd), 0) into v_total from public.deck_cards where deck_id = v_deck;
  if v_total <> v_formato then
    raise exception 'O deck precisa ter exatamente % cartas (atual: %).', v_formato, v_total
      using errcode = 'check_violation';
  end if;
  return null;
end;
$$;

revoke all on function public.validar_total_deck_cartas() from public;

drop trigger if exists deck_cards_total_check on public.deck_cards;
create constraint trigger deck_cards_total_check
  after insert or update or delete on public.deck_cards
  deferrable initially deferred
  for each row execute function public.validar_total_deck_cartas();

-- ===========================================================================
-- 5) RATINGS (1 por usuário por deck; autor não avalia o próprio deck)
-- ===========================================================================
create table if not exists public.ratings (
  id bigserial primary key,
  deck_id uuid not null references public.decks(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  nota int not null check (nota between 1 and 5),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (deck_id, user_id)
);

create index if not exists ratings_deck_id_idx on public.ratings (deck_id);
create index if not exists ratings_user_id_idx on public.ratings (user_id);

alter table public.ratings enable row level security;

drop policy if exists "ratings_select_public" on public.ratings;
drop policy if exists "ratings_insert_own" on public.ratings;
drop policy if exists "ratings_update_own" on public.ratings;
drop policy if exists "ratings_delete_own" on public.ratings;

create policy "ratings_select_public" on public.ratings
  for select using (true);
create policy "ratings_insert_own" on public.ratings
  for insert with check (
    auth.uid() = user_id
    and public.pode_publicar()
    and not exists (
      select 1 from public.decks d
      where d.id = deck_id and d.owner_id = auth.uid()
    )
  );
create policy "ratings_update_own" on public.ratings
  for update using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and public.pode_publicar()
    and not exists (
      select 1 from public.decks d
      where d.id = deck_id and d.owner_id = auth.uid()
    )
  );
create policy "ratings_delete_own" on public.ratings
  for delete using (auth.uid() = user_id);

revoke all on table public.ratings from anon, authenticated;
grant select on table public.ratings to anon, authenticated;
grant insert (deck_id, user_id, nota) on table public.ratings to authenticated;
grant update (nota, atualizado_em) on table public.ratings to authenticated;
grant delete on table public.ratings to authenticated;

-- Mantém atualizado_em coerente ao alterar a nota.
create or replace function public.touch_atualizado_em()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.atualizado_em := now();
  return new;
end;
$$;

drop trigger if exists ratings_touch_updated on public.ratings;
create trigger ratings_touch_updated
  before update on public.ratings
  for each row execute function public.touch_atualizado_em();

-- Sequências dos bigserial
grant usage, select on all sequences in schema public to authenticated;

-- ===========================================================================
-- 6) INCREMENT_DECK_USE (contador de usos; visitante anônimo pode abrir)
-- ===========================================================================
create or replace function public.increment_deck_use(p_deck_id uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.decks set usos = usos + 1 where id = p_deck_id;
$$;

revoke all on function public.increment_deck_use(uuid) from public;
grant execute on function public.increment_deck_use(uuid) to anon, authenticated;

-- ===========================================================================
-- 7) ADMIN + ESTATÍSTICAS DO META (restritas ao e-mail admin)
-- ===========================================================================
create table if not exists public.admins (
  email text primary key check (email = lower(email))
);

alter table public.admins enable row level security;
revoke all on table public.admins from anon, authenticated;
-- Sem policies: só postgres/service_role acessa a lista; is_admin() é security definer.

-- Troque/adicione o e-mail admin aqui (o mesmo de ADMIN_EMAILS em docs/js/config.js).
insert into public.admins (email) values ('admin@joano.com.br')
on conflict (email) do nothing;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admins a
    where a.email = lower(btrim(coalesce(auth.jwt() ->> 'email', '')))
  );
$$;

revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

create or replace function public.meta_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_decks jsonb;
  v_ratings jsonb;
  v_mais_usados jsonb;
  v_mais_bem jsonb;
  v_cartas jsonb;
  v_estrategias jsonb;
  v_semanas jsonb;
  v_total_decks int;
  v_total_aval int;
  v_media_geral numeric;
  v_exemplos int;
begin
  if not public.is_admin() then
    raise exception 'Acesso restrito ao painel do Meta (conta admin).'
      using errcode = 'insufficient_privilege';
  end if;

  with base as (
    select
      d.id, d.owner_id, d.nome, d.estrategia, d.formato, d.nota_autor, d.criado_em, d.usos, d.exemplo,
      coalesce(nullif(btrim(p.display_name), ''), 'Treinador') as autor,
      coalesce(p.avatar_url, '') as autor_avatar,
      (select count(*) from public.ratings r where r.deck_id = d.id and r.user_id <> d.owner_id)::int as total_aval,
      (select round(avg(r.nota)::numeric, 1) from public.ratings r where r.deck_id = d.id and r.user_id <> d.owner_id) as media,
      (select coalesce(sum(c.qtd), 0)::int from public.deck_cards c where c.deck_id = d.id) as total_cartas
    from public.decks d
    join public.profiles p on p.id = d.owner_id
  ), summary as (
    select
      b.*,
      case when b.formato = 50 then 'Longa · 50 cartas' else 'Simplificado · 20 cartas' end as formato_label
    from base b
  ), summary_json as (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', s.id, 'nome', s.nome, 'autor', s.autor, 'autorAvatar', s.autor_avatar,
      'formato', s.formato, 'formatoLabel', s.formato_label, 'estrategia', s.estrategia,
      'notaMedia', s.media, 'notaAutor', s.nota_autor, 'totalAvaliacoes', s.total_aval,
      'usos', s.usos, 'exemplo', s.exemplo, 'criadoEm', s.criado_em, 'totalCartas', s.total_cartas
    )), '[]'::jsonb) as j
    from summary s
  )
  select j,
    coalesce((select count(*) from summary), 0),
    coalesce((select sum(total_aval) from summary), 0),
    (select round(sum(media * total_aval) / nullif(sum(total_aval), 0), 1) from summary),
    coalesce((select count(*) from summary where exemplo), 0),
    coalesce((
      select jsonb_agg(x) from (
        select jsonb_build_object(
          'id', s.id, 'nome', s.nome, 'autor', s.autor, 'formato', s.formato, 'formatoLabel', s.formato_label,
          'estrategia', s.estrategia, 'notaMedia', s.media, 'notaAutor', s.nota_autor,
          'totalAvaliacoes', s.total_aval, 'usos', s.usos, 'exemplo', s.exemplo,
          'criadoEm', s.criado_em, 'totalCartas', s.total_cartas
        ) as x
        from summary s
        order by s.usos desc, coalesce(s.media, -1) desc, s.criado_em desc
        limit 5
      ) t
    ), '[]'::jsonb),
    coalesce((
      select jsonb_agg(x) from (
        select jsonb_build_object(
          'id', s.id, 'nome', s.nome, 'autor', s.autor, 'formato', s.formato, 'formatoLabel', s.formato_label,
          'estrategia', s.estrategia, 'notaMedia', s.media, 'notaAutor', s.nota_autor,
          'totalAvaliacoes', s.total_aval, 'usos', s.usos, 'exemplo', s.exemplo,
          'criadoEm', s.criado_em, 'totalCartas', s.total_cartas
        ) as x
        from summary s
        order by coalesce(s.media, -1) desc, s.total_aval desc, s.nota_autor desc, s.criado_em desc
        limit 5
      ) t
    ), '[]'::jsonb)
  into v_decks, v_total_decks, v_total_aval, v_media_geral, v_exemplos, v_mais_usados, v_mais_bem
  from summary_json;

  select coalesce(jsonb_agg(jsonb_build_object(
    'deckId', r.deck_id, 'userId', r.user_id, 'nota', r.nota,
    'criadoEm', r.criado_em, 'atualizadoEm', r.atualizado_em
  )), '[]'::jsonb)
  into v_ratings
  from public.ratings r;

  with cards as (
    select
      c.arquivo,
      count(distinct c.deck_id)::int as decks,
      sum(c.qtd)::int as copias
    from public.deck_cards c
    group by c.arquivo
  )
  select coalesce(jsonb_agg(x), '[]'::jsonb) into v_cartas
  from (
    select jsonb_build_object(
      'arquivo', k.arquivo, 'nome', k.arquivo, 'decks', k.decks, 'copias', k.copias,
      'percentual', case when v_total_decks > 0 then round((k.decks::numeric * 100) / v_total_decks) else 0 end
    ) as x
    from cards k
    order by k.decks desc, k.copias desc, k.arquivo asc
    limit 12
  ) t;

  with est as (
    select
      coalesce(nullif(btrim(d.estrategia), ''), 'Sem estratégia') as estrategia,
      count(*)::int as decks,
      coalesce(sum((select count(*) from public.ratings r where r.deck_id = d.id and r.user_id <> d.owner_id)), 0)::int as total_aval,
      coalesce(sum((select avg(r.nota) from public.ratings r where r.deck_id = d.id and r.user_id <> d.owner_id)
                   * (select count(*) from public.ratings r where r.deck_id = d.id and r.user_id <> d.owner_id)), 0) as soma
    from public.decks d
    group by 1
  )
  select coalesce(jsonb_agg(x), '[]'::jsonb) into v_estrategias
  from (
    select jsonb_build_object(
      'estrategia', e.estrategia, 'decks', e.decks, 'totalAvaliacoes', e.total_aval,
      'media', case when e.total_aval > 0 then round(e.soma / e.total_aval, 1) else null end
    ) as x
    from est e
    order by coalesce(case when e.total_aval > 0 then e.soma / e.total_aval else null end, -1) desc, e.decks desc
  ) t;

  with wk as (
    select date_trunc('week', d.criado_em) as w, 1 as decks, 0 as aval from public.decks d
    union all
    select date_trunc('week', r.criado_em) as w, 0 as decks, 1 as aval
    from public.ratings r join public.decks d on d.id = r.deck_id
    where r.user_id <> d.owner_id
  ), agg_wk as (
    select w, sum(decks)::int as decks, sum(aval)::int as aval from wk group by w
  ), bounds as (
    select min(w) as mi, max(w) as ma from agg_wk
  ), series as (
    select generate_series(b.mi, b.ma, interval '7 days') as w from bounds b where b.mi is not null
  ), last8 as (
    select s.w, coalesce(a.decks, 0) as decks, coalesce(a.aval, 0) as aval
    from series s left join agg_wk a on a.w = s.w
    order by s.w desc
    limit 8
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'chave', to_char(w, 'YYYY-MM-DD'),
    'rotulo', to_char(w, 'DD/MM'),
    'inicio', to_char(w at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'fim', to_char((w + interval '6 days') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'decks', decks, 'avaliacoes', aval
  ) order by w asc), '[]'::jsonb)
  into v_semanas
  from last8;

  return jsonb_build_object(
    'totalDecks', v_total_decks,
    'totalAvaliacoes', v_total_aval,
    'mediaGeral', v_media_geral,
    'exemplos', v_exemplos,
    'maisUsados', v_mais_usados,
    'maisBemAvaliados', v_mais_bem,
    'cartasMaisJogadas', v_cartas,
    'porEstrategia', v_estrategias,
    'semanas', v_semanas,
    'decks', v_decks,
    'ratings', v_ratings
  );
end;
$$;

revoke all on function public.meta_stats() from public, anon;
grant execute on function public.meta_stats() to authenticated;

-- View alternativa (mesma regra): retorna 0 linhas para quem não é admin.
create or replace view public.meta_stats_view
with (security_barrier = true) as
select public.meta_stats() as stats
where public.is_admin();

revoke all on table public.meta_stats_view from public, anon;
grant select on table public.meta_stats_view to authenticated;

-- ===========================================================================
-- 8) STORAGE: bucket 'avatars' (público para leitura; escrita na pasta do uid)
-- ===========================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set name = excluded.name,
      public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "avatars_public_read" on storage.objects;
drop policy if exists "avatars_insert_own" on storage.objects;
drop policy if exists "avatars_update_own" on storage.objects;
drop policy if exists "avatars_delete_own" on storage.objects;

create policy "avatars_public_read" on storage.objects
  for select using (bucket_id = 'avatars');

create policy "avatars_insert_own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "avatars_update_own" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "avatars_delete_own" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- ===========================================================================
-- 9) PERMISSÕES GERAIS
-- ===========================================================================
-- (Os grants de tabela/coluna já foram feitos seção por seção acima; aqui só
-- garantimos o uso do schema e das sequências.)
grant usage on schema public to anon, authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- ===========================================================================
-- FIM. Depois de rodar:
--   1. Authentication → URL Configuration: adicione https://joano.com.br/entrar.html
--      e https://joano.com.br/conta.html (+ decks.html se quiser OAuth pelo gate).
--   2. Authentication → Providers → Email: Confirm email ON, Secure password
--      change ON, senha mínima 8, Leaked password protection ON.
--   3. Providers → Google + SMTP externo + Rate limits + CAPTCHA Turnstile.
--   4. docs/js/config.js: SUPABASE_URL, SUPABASE_ANON_KEY (apenas anon) e ADMIN_EMAILS.
--   5. Troque/adicione o e-mail admin na tabela public.admins se for diferente.
-- ============================================================================
