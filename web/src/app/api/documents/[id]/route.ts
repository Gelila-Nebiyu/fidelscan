import { db, parseId } from "@/lib/db";

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (!id) return new Response(null, { status: 404 });
  const sql = await db();
  const rows = await sql`DELETE FROM documents WHERE id = ${id} RETURNING id`;
  return new Response(null, { status: rows.length ? 204 : 404 });
}
