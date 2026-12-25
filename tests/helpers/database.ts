import { readdirSync, readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'

const folder = new URL('../../supabase/migrations/', import.meta.url)

/** Every migration in order, on a database with Supabase's open default permissions. */
export async function makeDatabase(): Promise<PGlite> {
  const db = new PGlite({ extensions: { pgcrypto } })
  await db.exec(`
    create role authenticated; create role service_role bypassrls; create role anon;
    create schema auth; create schema extensions; create schema vault;
    create table auth.users (id uuid primary key, email text, is_anonymous boolean not null default false,
      created_at timestamptz not null default now(), last_sign_in_at timestamptz);
    create table auth.sessions (id uuid primary key default gen_random_uuid(),
      user_id uuid not null references auth.users (id) on delete cascade, updated_at timestamptz);
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    create function auth.jwt() returns jsonb language sql stable as $$ select '{}'::jsonb $$;
    create table vault.decrypted_secrets (name text, decrypted_secret text);
    grant usage on schema public, auth to authenticated, anon, service_role;
    alter default privileges in schema public grant all on tables to authenticated, anon, service_role;
    alter default privileges in schema public grant execute on functions to authenticated, anon, service_role;
  `)
  for (const file of readdirSync(folder).sort()) await db.exec(readFileSync(new URL(file, folder), 'utf8'))
  return db
}

export const actAs = (db: PGlite) => async (role: 'anon' | 'authenticated' | 'service_role', uid: string, sql: string) => {
  await db.exec(`set test.uid = '${uid}'; set role ${role}`)
  try {
    return (await db.query<Record<string, unknown>>(sql)).rows
  } finally {
    await db.exec('reset role')
  }
}
