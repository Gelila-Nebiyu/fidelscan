import postgres from "postgres";

const g = globalThis as unknown as { sql?: postgres.Sql; ready?: Promise<unknown> };

export async function db() {
  const sql = (g.sql ??= postgres(
    process.env.DATABASE_URL ?? "postgres://fidel:fidel@localhost:5432/fidelscan",
    { onnotice: () => {} },
  ));
  g.ready ??= sql`
    CREATE TABLE IF NOT EXISTS documents (
      id serial PRIMARY KEY,
      title text NOT NULL,
      mode text NOT NULL CHECK (mode IN ('handwritten', 'printed')),
      created_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS pages (
      id serial PRIMARY KEY,
      document_id int NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      number int NOT NULL,
      width int NOT NULL,
      height int NOT NULL,
      image bytea NOT NULL,
      words jsonb NOT NULL,
      text text NOT NULL
    );
    CREATE INDEX IF NOT EXISTS pages_document_id ON pages(document_id);
  `.simple().catch((e) => { g.ready = undefined; throw e; });
  await g.ready;
  return sql;
}

export function parseId(s: string): number | null {
  const n = Number(s);
  return Number.isInteger(n) && n > 0 && n < 2 ** 31 ? n : null;
}
