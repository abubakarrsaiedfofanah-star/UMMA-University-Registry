-- RLS is the row boundary; SQL privileges are a separate table/function boundary.
-- Keep browser roles from touching registry tables or sequences until a reviewed
-- role-specific RPC or table grant is introduced explicitly.
do $$
declare
  relation record;
begin
  for relation in
    select c.oid::regclass as relation_name
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind in ('r', 'p', 'v', 'm', 'S', 'f')
  loop
    execute format('revoke all privileges on %s from anon, authenticated', relation.relation_name);
  end loop;
end
$$;

-- Future tables owned by the standard Supabase migration role start private too.
alter default privileges for role postgres in schema public
  revoke all privileges on tables from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all privileges on sequences from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke execute on functions from public, anon, authenticated;
