import type { PGlite } from '@electric-sql/pglite'

type Row = Record<string, unknown>
type Reply = { data: unknown; error: { message: string; code?: string } | null }

/** The small part of the supabase-js query builder that src/data uses, on top of a local Postgres. */
export function fakeSupabase(getDb: () => PGlite) {
  const run = async (sql: string, args: unknown[]): Promise<Reply> => {
    try {
      return { data: (await getDb().query<Row>(sql, args)).rows, error: null }
    } catch (e) {
      const error = e as { message: string; code?: string }
      return { data: null, error: { message: error.message, code: error.code } }
    }
  }
  const param = (v: unknown) => (v !== null && typeof v === 'object' && !Array.isArray(v) ? JSON.stringify(v) : v)

  function from(table: string) {
    let head = ''
    let tail = ''
    const args: unknown[] = []
    const where: string[] = []
    let order = ''
    const add = (v: unknown) => `$${args.push(param(v))}`
    const send = () => run(`${head}${where.length ? ` where ${where.join(' and ')}` : ''}${tail}${order}`, args)
    const write = (input: Row | Row[], upsert: boolean, key = 'id') => {
      const rows = Array.isArray(input) ? input : [input]
      const cols = Object.keys(rows[0])
      head = `insert into ${table} (${cols}) values ${rows.map((r) => `(${cols.map((c) => add(r[c]))})`)}`
      if (upsert) tail = ` on conflict (${key}) do update set ${cols.map((c) => `${c} = excluded.${c}`)}`
      return query
    }
    const query = {
      select(cols = '*') { head = `select ${cols} from ${table}`; return query },
      insert: (rows: Row | Row[]) => write(rows, false),
      upsert: (rows: Row | Row[], o?: { onConflict?: string }) => write(rows, true, o?.onConflict),
      delete() { head = `delete from ${table}`; return query },
      eq(col: string, v: unknown) { where.push(`${col} = ${add(v)}`); return query },
      gte(col: string, v: unknown) { where.push(`${col} >= ${add(v)}`); return query },
      lte(col: string, v: unknown) { where.push(`${col} <= ${add(v)}`); return query },
      in(col: string, v: unknown[]) { where.push(`${col}::text = any(${add(v)})`); return query },
      order(col: string) { order = ` order by ${col}`; return query },
      async maybeSingle(): Promise<Reply> {
        const { data, error } = await send()
        return { data: (data as Row[] | null)?.[0] ?? null, error }
      },
      then: (ok: (r: Reply) => unknown, no?: (e: unknown) => unknown) => send().then(ok, no),
    }
    return query
  }

  return {
    from,
    async rpc(name: string, params: Row): Promise<Reply> {
      const keys = Object.keys(params)
      const { data, error } = await run(
        `select ${name}(${keys.map((k, i) => `${k} => $${i + 1}`)}) as value`,
        keys.map((k) => (k === 'changes' ? JSON.stringify(params[k]) : params[k])),
      )
      return { data: (data as Row[] | null)?.[0]?.value ?? null, error }
    },
  }
}
