-- Everything that must be the same after a restore, one line each (docs/BACKUPS.md).
-- "rows" lines change as people play. The rest only changes with a migration.
\set QUIET on
\pset tuples_only on
\pset format unaligned
select 'rows ' || t || ' ' || (xpath('/row/n/text()', query_to_xml(format('select count(*) || '':'' || coalesce(md5(string_agg(md5(x::text), '''' order by md5(x::text))), ''-'') as n from %s x', t), false, true, '')))[1]
from (
  select format('%I.%I', schemaname, tablename) as t from pg_tables where schemaname = 'public'
  union all values ('auth.users'), ('auth.identities'), ('supabase_migrations.schema_migrations')
) s order by t;
select 'table ' || c.relname || ' kind=' || c.relkind::text || ' rls=' || c.relrowsecurity || ' options=' || coalesce(c.reloptions::text, '')
from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v', 'm', 'S') order by c.relname;
select 'policy ' || tablename || ' ' || policyname || ' ' || cmd || ' ' || roles::text || ' ' || md5(coalesce(qual, '') || '|' || coalesce(with_check, ''))
from pg_policies where schemaname = 'public' order by tablename, policyname;
select 'grant ' || c.relname || ' ' || coalesce(a.grantee::regrole::text, '?') || ' ' || string_agg(a.privilege_type, ',' order by a.privilege_type)
from pg_class c, aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) a
where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v', 'm') and a.grantee::regrole::text in ('anon', 'authenticated', 'service_role', '-')
group by c.relname, a.grantee order by c.relname, a.grantee::regrole::text;
select 'function ' || p.oid::regprocedure || ' definer=' || p.prosecdef || ' config=' || coalesce(p.proconfig::text, '') || ' body=' || md5(p.prosrc)
  || ' callers=' || coalesce((select string_agg(a.grantee::regrole::text, ',' order by a.grantee::regrole::text)
    from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a where a.grantee::regrole::text in ('anon', 'authenticated', 'service_role', '-')), '')
from pg_proc p where p.pronamespace = 'public'::regnamespace order by p.oid::regprocedure::text;
select 'trigger ' || tgrelid::regclass || ' ' || tgname || ' ' || tgfoid::regproc from pg_trigger t
where not tgisinternal and tgrelid in (select oid from pg_class where relnamespace = 'public'::regnamespace) order by 1;
select 'constraint ' || conrelid::regclass || ' ' || conname || ' ' || md5(pg_get_constraintdef(oid)) from pg_constraint
where connamespace = 'public'::regnamespace and conrelid <> 0 order by 1;
