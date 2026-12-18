-- Limites obrigatórios por valor de carta (regra do jogo), aplicados no servidor.
-- Valor 2: até 10 cartas | Valor 3: até 2 | Valor 4, 5, 6 e 7: até 1 cada | Valor 0, 1 e armas/efeitos: sem limite.
-- Rodar uma vez no SQL Editor do Supabase. Reexecutar é seguro.
create table if not exists public.card_values (arquivo text primary key, valor int not null);
alter table public.card_values enable row level security;
drop policy if exists card_values_read on public.card_values;
create policy card_values_read on public.card_values for select using (true);
insert into public.card_values (arquivo, valor) values
  ('aprendiz', 0),
  ('andria-e-andrey', 2),
  ('bhanda-bhenda-bhinda-bhonda-e-januario', 2),
  ('ryzu-e-gora', 3),
  ('floriano-e-cao-bola', 3),
  ('joano-promo', 2),
  ('toon-ryzu-copia', 2),
  ('toon-cao-bola-teste', 2),
  ('toon-joano-teste-copia', 2),
  ('carta-esquilograma-da-copa-v2', 2),
  ('carta-ryzu-v2', 2),
  ('joano-carta-v2', 2),
  ('andria-carta-v2', 2),
  ('carta-andrey-v2', 3),
  ('carta-emma-v2', 3),
  ('carta-gregory-v2', 3),
  ('gora-carta-v2', 2),
  ('celena-carta-v2', 2),
  ('esquilograma-carta-v2', 2),
  ('cao-bola-marrom-carta-v2', 2),
  ('joano-e-kynos', 5),
  ('carta-apodrecido-full-v2', 5),
  ('guarda-carta-v2', 1),
  ('cacador-carta-v3', 1),
  ('carta-preguica-v2', 2),
  ('assassino-carta-v2', 1),
  ('ryco-carta-v2', 1),
  ('carta-astolfo-v2', 2),
  ('arqueiro-carta-v3', 1),
  ('carta-javaleo-v2', 2),
  ('desarmador-carta-v2', 1),
  ('ladrao-carta-v3', 1),
  ('carta-rod-v2', 3),
  ('formiga-lume-carta-v2', 1),
  ('carta-varez-v2', 2),
  ('andria-carta-full-v2', 2),
  ('mirian-carta-v2', 2),
  ('funga-funga-carta-v2', 1),
  ('floriano-carta-v2', 1),
  ('mauricio-carta-v2', 2),
  ('sentinela-velho-carta-v2', 1),
  ('fred-carta-v2', 2),
  ('sentinela-novo-carta-v2', 2),
  ('andy-carta-v2', 3),
  ('dih-carta-v2', 2),
  ('caranga-gigante-carta-v2', 3),
  ('cao-bola-marrom-full-3-carta-v2', 2),
  ('trio-full-chico', 4),
  ('andrey-full-weeby', 3),
  ('carta-palla-v2', 3),
  ('carta-faella-v2', 2),
  ('carta-zele-v2', 3),
  ('carta-matilda-v2', 2),
  ('carta-kuri-v2', 3),
  ('carta-cici-v2', 1),
  ('carta-lotu-v2', 3),
  ('carta-brike-v2', 3),
  ('carta-mineiro-v2', 1),
  ('esquilograma-full-cassio', 2),
  ('joano-full-pixel', 2),
  ('ryzu-full-pixel', 2),
  ('carta-rei-carlos-v2', 4),
  ('carta-celena-full-v2', 2),
  ('agricultor-de-teto', 1),
  ('athos', 2),
  ('alquimista', 1),
  ('porthos', 2),
  ('artesao', 1),
  ('seu-ferreira', 1),
  ('coletor', 1),
  ('raposa-de-crifre', 2),
  ('joseney', 2),
  ('furao-da-meia-noite', 3),
  ('aramis', 2),
  ('besta-de-feno', 4),
  ('toon-varez', 2),
  ('ryco-full-art-hot-prata', 1),
  ('dih-full-art-hot-dourado', 2)
on conflict (arquivo) do update set valor = excluded.valor;

create or replace function public.validar_limite_valor()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_deck uuid; r record; v_lim int;
begin
  v_deck := coalesce(new.deck_id, old.deck_id);
  for r in
    select cv.valor, sum(dc.qtd)::int as total
    from public.deck_cards dc join public.card_values cv on cv.arquivo = dc.arquivo
    where dc.deck_id = v_deck group by cv.valor
  loop
    v_lim := case r.valor when 2 then 10 when 3 then 2 when 4 then 1 when 5 then 1 when 6 then 1 when 7 then 1 else null end;
    if v_lim is not null and r.total > v_lim then
      raise exception 'Limite de cartas de valor %: máximo % (o deck tem %).', r.valor, v_lim, r.total using errcode = '23514';
    end if;
  end loop;
  return null;
end $$;
revoke all on function public.validar_limite_valor() from public;

drop trigger if exists deck_cards_limite_valor on public.deck_cards;
create constraint trigger deck_cards_limite_valor
  after insert or update on public.deck_cards
  deferrable initially deferred
  for each row execute function public.validar_limite_valor();
