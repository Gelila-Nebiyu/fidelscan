import { db } from "@/lib/db";
import { wordsToText, type Word } from "@/lib/text";

type OcrResponse = { pages: { width: number; height: number; image: string; words: Word[] }[] };

export async function POST(req: Request) {
  const form = await req.formData();
  const file = form.get("file");
  const mode = form.get("mode");
  if (!(file instanceof File) || (mode !== "handwritten" && mode !== "printed"))
    return Response.json({ error: "Choose a file and a text type." }, { status: 400 });

  const body = new FormData();
  body.set("file", file);
  body.set("mode", mode);
  let res: Response;
  try {
    res = await fetch(`${process.env.OCR_URL ?? "http://localhost:8000"}/ocr`, { method: "POST", body });
  } catch {
    return Response.json({ error: "The OCR service isn't running." }, { status: 502 });
  }
  if (!res.ok) {
    const e = await res.json().catch(() => null);
    return Response.json({ error: e?.detail ?? "OCR failed." }, { status: res.status });
  }
  const { pages } = (await res.json()) as OcrResponse;
  const sql = await db();
  const id = await sql.begin(async (tx) => {
    const title = file.name.replace(/\.[^.]+$/, "") || "Untitled";
    const [doc] = await tx`INSERT INTO documents (title, mode) VALUES (${title}, ${mode}) RETURNING id`;
    for (const [i, p] of pages.entries())
      await tx`INSERT INTO pages (document_id, number, width, height, image, words, text)
        VALUES (${doc.id}, ${i + 1}, ${p.width}, ${p.height}, ${Buffer.from(p.image, "base64")},
                ${tx.json(p.words)}, ${wordsToText(p.words)})`;
    return doc.id as number;
  });
  return Response.json({ id }, { status: 201 });
}
