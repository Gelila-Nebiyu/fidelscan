import Link from "next/link";
import { notFound } from "next/navigation";
import PrintButton from "@/components/PrintButton";
import { db, parseId } from "@/lib/db";

export default async function Print({ params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (!id) notFound();
  const sql = await db();
  const pages = await sql`SELECT text FROM pages WHERE document_id = ${id} ORDER BY number`;
  if (!pages.length) notFound();
  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-6 flex justify-between print:hidden">
        <Link href={`/documents/${id}`} className="text-sm text-ink-2">← Back to editor</Link>
        <PrintButton />
      </div>
      {pages.map((p, i) => (
        <article key={i} className="geez mb-8 whitespace-pre-wrap bg-white p-10 break-after-page print:mb-0 print:p-0">{p.text}</article>
      ))}
    </div>
  );
}
