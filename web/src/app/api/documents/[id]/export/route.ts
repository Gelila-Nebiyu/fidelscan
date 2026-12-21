import { Document, Packer, PageBreak, Paragraph, TextRun } from "docx";
import { db, parseId } from "@/lib/db";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (!id) return new Response(null, { status: 404 });
  const sql = await db();
  const [doc] = await sql`SELECT title FROM documents WHERE id = ${id}`;
  if (!doc) return new Response(null, { status: 404 });
  const pages = await sql`SELECT text FROM pages WHERE document_id = ${id} ORDER BY number`;
  const children = pages.flatMap((p, i) => [
    ...(i ? [new Paragraph({ children: [new PageBreak()] })] : []),
    ...(p.text as string).split("\n").map(
      (line) => new Paragraph({ children: [new TextRun({ text: line, font: "Nyala" })] }),
    ),
  ]);
  const file = await Packer.toBuffer(new Document({ sections: [{ children }] }));
  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="document-${id}.docx"; filename*=UTF-8''${encodeURIComponent(doc.title).replace(/'/g, "%27")}.docx`,
    },
  });
}
