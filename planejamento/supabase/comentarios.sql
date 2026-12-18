-- Comentários nas avaliações de decks (até 500 caracteres). Rodar uma vez no SQL Editor do Supabase.
-- Sem este arquivo o site continua salvando a nota; só o comentário deixa de ser gravado.
alter table public.ratings add column if not exists comentario text not null default '' check (char_length(comentario) <= 500);
grant insert (deck_id, user_id, nota, comentario) on table public.ratings to authenticated;
grant update (nota, comentario, atualizado_em) on table public.ratings to authenticated;
-- Leitura pública já existe (ratings_select_public); quem comenta continua limitado por pode_publicar() nas policies de insert/update.
