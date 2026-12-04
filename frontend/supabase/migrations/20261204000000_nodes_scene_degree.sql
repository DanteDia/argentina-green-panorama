-- How connected each node is to the art scene: the relationships that shape it (who represents, shows, collects,
-- awards, organizes or curates whom), counted in both directions. Guessed ownership (en_coleccion_de below 0.75) counts
-- only once the public pages would show it. Lists sort by this instead of Instagram followers,
-- which ranked a president, TV celebrities and a football club's museum above the gallery circuit.
-- escena-arte's sync_supabase.py calls refresh_scene_degree() after each graph load; re-runnable.
alter table nodes add column if not exists scene_degree integer not null default 0;
grant select (scene_degree) on nodes to authenticated;
create index if not exists nodes_arte_scene_degree on nodes (categoria, scene_degree desc) where industries && array['arte'];

create or replace function refresh_scene_degree() returns integer language sql set search_path = public as $$
  with e as (
    select source_id as id from edges where relationship_type in ('representado_por', 'expuso_en', 'en_coleccion_de', 'participo_en', 'premiado_en', 'organiza', 'curo')
      and (relationship_type <> 'en_coleccion_de' or confidence >= 0.75)
    union all
    select target_id from edges where relationship_type in ('representado_por', 'expuso_en', 'en_coleccion_de', 'participo_en', 'premiado_en', 'organiza', 'curo')
      and (relationship_type <> 'en_coleccion_de' or confidence >= 0.75)
  ), d as (select id, count(*)::int as n from e group by 1),
  u as (
    update nodes n set scene_degree = coalesce(d.n, 0)
      from nodes m left join d on d.id = m.id
     where m.id = n.id and n.scene_degree is distinct from coalesce(d.n, 0)
    returning 1
  )
  select count(*)::int from u;
$$;
revoke execute on function refresh_scene_degree() from public, anon, authenticated;

select refresh_scene_degree();
