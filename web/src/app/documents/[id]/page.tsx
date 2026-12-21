import { notFound } from "next/navigation";
import Editor from "@/components/Editor";
import { db, parseId } from "@/lib/db";
import type { Word } from "@/lib/text";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (!id) notFound();
  const sql = await db();
  const [doc] = await sql`SELECT title FROM documents WHERE id = ${id}`;
  if (!doc) notFound();
  const pages = await sql<{ id: number; number: number; width: number; height: number; words: Word[] }[]>`
    SELECT id, number, width, height, words FROM pages WHERE document_id = ${id} ORDER BY number`;
  return <Editor id={id} title={doc.title} pages={[...pages]} />;
}
