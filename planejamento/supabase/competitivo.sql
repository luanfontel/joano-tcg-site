-- Competitivo: torneios oficiais com aprovação do admin. Rodar uma vez no SQL Editor do Supabase.
-- Depende de schema.sql (tabelas decks, admins e funções is_admin() e pode_publicar()).
create table if not exists public.torneios (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nome text not null check (char_length(nome) between 2 and 80),
  local_tipo text not null check (local_tipo in ('loja','evento')),
  local_nome text not null check (char_length(local_nome) between 1 and 80),
  organizador text not null check (char_length(organizador) between 2 and 60),
  inicio date,
  formato text check (formato is null or char_length(formato) <= 30),
  jogadores int check (jogadores is null or jogadores between 2 and 1024),
  campeao_nome text not null check (char_length(campeao_nome) between 1 and 60),
  deck_id uuid references public.decks(id) on delete set null,
  banidas text[] not null default '{}' check (cardinality(banidas) <= 10),
  status text not null default 'pendente' check (status in ('pendente','aprovado','recusado')),
  motivo text check (motivo is null or char_length(motivo) <= 300),
  criado_em timestamptz not null default now(),
  aprovado_em timestamptz
);
create index if not exists torneios_status_idx on public.torneios (status, inicio desc);
alter table public.torneios enable row level security;

drop policy if exists "torneios_select" on public.torneios;
drop policy if exists "torneios_insert" on public.torneios;
drop policy if exists "torneios_update_admin" on public.torneios;
create policy "torneios_select" on public.torneios
  for select using (status = 'aprovado' or owner_id = auth.uid() or public.is_admin());
create policy "torneios_insert" on public.torneios
  for insert with check (auth.uid() = owner_id and status = 'pendente' and public.pode_publicar());
create policy "torneios_update_admin" on public.torneios
  for update using (public.is_admin()) with check (public.is_admin());

revoke all on table public.torneios from anon, authenticated;
grant select on table public.torneios to anon, authenticated;
grant insert (nome, local_tipo, local_nome, organizador, inicio, formato, jogadores, campeao_nome, deck_id, banidas)
  on table public.torneios to authenticated;
grant update (status, motivo, aprovado_em) on table public.torneios to authenticated;
-- Só admins (tabela public.admins) conseguem aprovar ou recusar: a policy de update exige is_admin().

-- Administrador que aprova torneios (mesmo e-mail de ADMIN_EMAILS em docs/js/config.js).
insert into public.admins (email) values ('luancostademiranda@gmail.com') on conflict (email) do nothing;

-- Visitantes (anon) precisam executar is_admin() para a policy de leitura funcionar; para eles ela retorna false.
grant execute on function public.is_admin() to anon;
