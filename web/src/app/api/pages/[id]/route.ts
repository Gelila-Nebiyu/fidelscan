import { db, parseId } from "@/lib/db";
import { isWord, wordsToText } from "@/lib/text";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (!id) return new Response(null, { status: 404 });
  const body = await req.json().catch(() => null);
  if (!Array.isArray(body?.words) || !body.words.every(isWord))
    return Response.json({ error: "Invalid words" }, { status: 400 });
  const sql = await db();
  const rows = await sql`UPDATE pages SET words = ${sql.json(body.words)}, text = ${wordsToText(body.words)}
    WHERE id = ${id} RETURNING id`;
  return new Response(null, { status: rows.length ? 204 : 404 });
}
