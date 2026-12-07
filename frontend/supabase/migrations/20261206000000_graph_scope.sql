-- The map's graph in one query: the nodes of the asked industries, the edges of the asked types between them, and over
-- p_max nodes only the p_max most connected (ties keep their order by created_at, id), and only the edges between them.
-- /api/graph read both tables through PostgREST's 1,000-row pages, each an ORDER BY ... OFFSET over the whole table:
-- ~47 full scans and ~4 MB of egress a cache miss, which on the Nano compute spent the disk IO budget (2026-12-06).
-- p_slim returns only what a map draws: nodes as id, nombre, followers, cluster, categoria, and edges as
-- [source, target, type], the ends given by their place in `nodes`.
-- Only the server reads the graph (service role); re-runnable.
create or replace function graph_scope(p_industries text[] default null, p_types text[] default null, p_max integer default 1000, p_slim boolean default false)
-- 30s, not the API's 8s: on the Nano compute this runs ~4s healthy and over 8s when starved;
-- it runs about once a day per view, after which the CDN serves the result
returns json language sql stable set search_path = public set statement_timeout = '30s' as $$
  with n as (
    select id, row_number() over (order by created_at, id) as ord
      from nodes where p_industries is null or industries && p_industries
  ),
  e as (
    select x.id, x.source_id, x.target_id, x.relationship_type, x.description, x.confidence, x.source, x.created_at
      from edges x
      join n s on s.id = x.source_id
      join n t on t.id = x.target_id
     where p_types is null or x.relationship_type = any(p_types)
  ),
  d as (select id, count(*) as c from (select source_id as id from e union all select target_id from e) y group by 1),
  k as (
    select n.id, row_number() over (order by case when (select count(*) from n) > p_max then coalesce(d.c, 0) else 0 end desc, n.ord) as rk
      from n left join d on d.id = n.id
  ),
  kept as (select id, rk from k where rk <= p_max),
  ke as (
    select e.*, a.rk as s_rk, b.rk as t_rk
      from e join kept a on a.id = e.source_id join kept b on b.id = e.target_id
  )
  select case when p_slim then json_build_object(
    'nodes', coalesce((select json_agg(json_build_object('id', x.id, 'nombre', x.nombre, 'followers', x.followers, 'cluster', x.cluster, 'categoria', x.categoria) order by kept.rk)
                         from kept join nodes x on x.id = kept.id), '[]'::json),
    'links', coalesce((select json_agg(json_build_array(s_rk - 1, t_rk - 1, relationship_type) order by created_at, id) from ke), '[]'::json)
  ) else json_build_object(
    'nodes', coalesce((select json_agg(json_build_object(
                         'id', x.id, 'nombre', x.nombre, 'link', x.link, 'followers', x.followers, 'cluster', x.cluster, 'categoria', x.categoria,
                         'quien_fondea', x.quien_fondea, 'aliados_portfolio', x.aliados_portfolio, 'clientes', x.clientes, 'descripcion', x.descripcion,
                         'logo_url', x.logo_url, 'industries', x.industries, 'industry', x.industry, 'verified', x.verified,
                         'verification_tx', x.verification_tx, 'verification_attempts', x.verification_attempts,
                         'verification_status', x.verification_status, 'verification_failure_reason', x.verification_failure_reason,
                         'verification_details', x.verification_details, 'source', x.source) order by kept.rk)
                         from kept join nodes x on x.id = kept.id), '[]'::json),
    'edges', coalesce((select json_agg(json_build_object('id', id, 'source_id', source_id, 'target_id', target_id, 'relationship_type', relationship_type,
                         'description', left(description, 200), 'confidence', confidence, 'source', source) order by created_at, id) from ke), '[]'::json)
  ) end;
$$;
revoke execute on function graph_scope(text[], text[], integer, boolean) from public, anon, authenticated;
grant execute on function graph_scope(text[], text[], integer, boolean) to service_role;
