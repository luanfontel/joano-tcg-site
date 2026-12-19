-- Nivel Staff (administradores do site). Rodar uma vez no SQL Editor do Supabase.
-- Staff = e-mails da tabela public.admins (is_admin()). Para adicionar alguem:
--   insert into public.admins (email) values ('email@exemplo.com');
-- Tambem coloque o e-mail em ADMIN_EMAILS (docs/js/config.js) para o painel aparecer no site.

-- 0) Contas Staff (Luan Costa, Matheus Malcher, GUSTAVO CORDEIRO, Joao Gabriel Abnader), pelo id do perfil
insert into public.admins (email)
select lower(btrim(u.email)) from auth.users u
where u.id in (
  '5b476270-1e55-4dc9-ba6a-92bbc3dbb2fb',
  '6bde7d63-477a-455f-beaa-22e703a8476a',
  '76052ddc-3a80-4dfc-8750-a6f4d67e5ed9',
  'e8c27e89-b14e-4fea-b59a-8d5bb0d75148')
  and u.email is not null
on conflict (email) do nothing;
-- Conferir: select * from public.admins;

-- 1) Torneios: rascunho e agendado; campeao so e obrigatorio quando o torneio e publicado
alter table public.torneios drop constraint if exists torneios_status_check;
alter table public.torneios add constraint torneios_status_check
  check (status in ('rascunho','agendado','pendente','aprovado','recusado'));
alter table public.torneios alter column campeao_nome drop not null;
alter table public.torneios drop constraint if exists torneios_campeao_nome_check;
alter table public.torneios add constraint torneios_campeao_nome_check
  check (campeao_nome is null or char_length(campeao_nome) between 1 and 60);
alter table public.torneios add column if not exists descricao text check (descricao is null or char_length(descricao) <= 500);

-- 2) Leitura: publico ve aprovado e agendado; rascunho so staff/dono
drop policy if exists "torneios_select" on public.torneios;
create policy "torneios_select" on public.torneios
  for select using (status in ('aprovado','agendado') or owner_id = auth.uid() or public.is_admin());

-- 3) Staff: criar, editar e apagar qualquer torneio
drop policy if exists "torneios_staff_insert" on public.torneios;
drop policy if exists "torneios_staff_delete" on public.torneios;
create policy "torneios_staff_insert" on public.torneios
  for insert with check (public.is_admin() and auth.uid() = owner_id);
create policy "torneios_staff_delete" on public.torneios
  for delete using (public.is_admin());
grant insert (status, descricao) on table public.torneios to authenticated;
grant update (nome, local_tipo, local_nome, organizador, inicio, formato, jogadores, campeao_nome, deck_id, banidas, descricao, status, motivo, aprovado_em) on table public.torneios to authenticated;
grant delete on table public.torneios to authenticated;

-- 4) Decks da comunidade: staff edita dados e apaga (cartas do jogo nao sao afetadas; deck_cards e ratings saem em cascade)
drop policy if exists "decks_update_staff" on public.decks;
drop policy if exists "decks_delete_staff" on public.decks;
create policy "decks_update_staff" on public.decks
  for update using (public.is_admin()) with check (public.is_admin());
create policy "decks_delete_staff" on public.decks
  for delete using (public.is_admin());
grant update (nome, estrategia, resultados, campeao) on table public.decks to authenticated;

-- 5) Etiqueta STAFF publica: devolve so os ids das contas Staff (nunca e-mails)
create or replace function public.staff_ids()
returns setof uuid
language sql stable security definer set search_path = public
as $$
  select u.id from auth.users u
  join public.admins a on a.email = lower(btrim(u.email));
$$;
revoke all on function public.staff_ids() from public;
grant execute on function public.staff_ids() to anon, authenticated;
