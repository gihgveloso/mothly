import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'

export const A = '00000000-0000-4000-8000-00000000000a'
export const B = '00000000-0000-4000-8000-00000000000b'

/** A local Postgres with the few pieces of Supabase that the migration relies on. */
export async function openDb() {
  const db = new PGlite({ parsers: { 1082: (v: string) => v, 1184: (v: string) => v } }) // dates as text, like the Supabase API
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth, public to anon, authenticated;
    insert into auth.users values ('${A}'), ('${B}');
  `)
  for (const file of ['001_init', '002_blocks', '003_phrase', '004_calendar', '005_notes_goals_books', '006_reminders']) await db.exec(readFileSync(`supabase/migrations/${file}.sql`, 'utf8'))
  return db
}

export async function actAs(db: PGlite, user: string | null) {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${user ?? ''}', false); set role ${user ? 'authenticated' : 'anon'};`)
}
