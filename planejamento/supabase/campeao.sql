-- Selo de campeão nos decks (torneio, loja, data, vencedor, foto pequena e hash do e-mail).
-- Rodar uma vez no SQL Editor do Supabase. Sem isso o deck é publicado normalmente, só sem o selo.
alter table public.decks add column if not exists campeao jsonb;
alter table public.decks drop constraint if exists decks_campeao_tamanho;
alter table public.decks add constraint decks_campeao_tamanho check (campeao is null or pg_column_size(campeao) < 130000);
grant insert (campeao) on table public.decks to authenticated;
-- O e-mail do campeão nunca é guardado: só o SHA-256 dele, usado para creditar o título a quem tiver conta.
