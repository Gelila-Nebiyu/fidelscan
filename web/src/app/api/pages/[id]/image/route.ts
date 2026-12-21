import { db, parseId } from "@/lib/db";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (!id) return new Response(null, { status: 404 });
  const sql = await db();
  const [row] = await sql`SELECT image FROM pages WHERE id = ${id}`;
  if (!row) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(row.image), { headers: { "Content-Type": "image/jpeg" } });
}
