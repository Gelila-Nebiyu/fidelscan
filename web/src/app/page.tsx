import Link from "next/link";
import Specimen from "@/components/Specimen";
import Upload from "@/components/Upload";
import { db } from "@/lib/db";
import { escapeLike, snippet } from "@/lib/text";

export const dynamic = "force-dynamic";

const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });

export default async function Home({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const raw = (await searchParams).q;
  const q = (typeof raw === "string" ? raw : "").trim();
  const like = `%${escapeLike(q)}%`;
  const sql = await db();
  const docs = await sql`
    SELECT d.id, d.title, d.mode, d.created_at, count(p.id)::int AS pages, min(p.id) AS first_page,
           string_agg(p.text, ' ' ORDER BY p.number) AS text
    FROM documents d JOIN pages p ON p.document_id = d.id
    GROUP BY d.id
    HAVING ${q} = '' OR d.title ILIKE ${like} OR string_agg(p.text, ' ' ORDER BY p.number) ILIKE ${like}
    ORDER BY d.created_at DESC LIMIT 100`;

  return (
    <div className="space-y-20">
      <section className="grid items-start gap-12 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div>
          <h1 className="text-balance text-5xl font-semibold leading-[1.05] tracking-tight">Handwritten Amharic, typed out.</h1>
          <p className="mt-5 max-w-[44ch] text-lg text-ink-2">
            Add a photo or PDF. FidelScan reads it, marks the words it isn&apos;t sure about, and lets you fix them next to the original.
          </p>
          <Upload />
        </div>
        <Specimen />
      </section>

      <section id="library" className="scroll-mt-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 className="text-2xl font-semibold tracking-tight">Library</h2>
          <form role="search" className="w-full sm:w-80">
            <label htmlFor="q" className="sr-only">Search your documents</label>
            <input id="q" name="q" defaultValue={q} placeholder="Search by Amharic or English word"
              className="w-full rounded-md border border-line bg-surface px-3 py-2 outline-none placeholder:text-ink-2/70 focus:border-ink" />
          </form>
        </div>
        <p className="mt-2 text-sm text-ink-2" aria-live="polite">
          {q ? `${docs.length} ${docs.length === 1 ? "document matches" : "documents match"} “${q}”` : `${docs.length} ${docs.length === 1 ? "document" : "documents"}`}
        </p>

        {docs.length === 0 ? (
          <p className="mt-6 border-t border-line pt-6 text-ink-2">
            {q ? `Nothing matches “${q}”. Try a shorter word, or clear the search.` : "No documents yet. Add a photo above, or try a sample, and it will show up here."}
          </p>
        ) : (
          <ul className="mt-4 border-t border-line">
            {docs.map((d) => {
              const s = snippet(d.text as string, q);
              return (
                <li key={d.id} className="border-b border-line">
                  <Link href={`/documents/${d.id}`} className="group flex gap-5 py-4">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/api/pages/${d.first_page}/image`} alt="" loading="lazy"
                      className="h-20 w-16 shrink-0 rounded-sm border border-line bg-white object-cover object-top" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-x-3">
                        <span className="font-semibold group-hover:underline">{d.title}</span>
                        <span className="text-sm text-ink-2">
                          {d.mode === "handwritten" ? "Handwritten" : "Printed"}, {d.pages} {d.pages === 1 ? "page" : "pages"}, {date.format(d.created_at)}
                        </span>
                      </div>
                      <p className="geez mt-1 line-clamp-2 text-ink-2">
                        {!d.text ? "No text found" : <>{s.before}{s.hit && <mark>{s.hit}</mark>}{s.after}</>}
                      </p>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="grid gap-6 border-t border-line pt-12 lg:grid-cols-[1fr_2fr]">
        <h2 className="text-2xl font-semibold tracking-tight">What this is</h2>
        <div className="max-w-[62ch] text-ink-2">
          <p>
            Amharic is written in Ge&apos;ez script, which has more than 260 distinct letters, and most OCR software struggles with it, especially handwriting. FidelScan finds each word on the page, reads it with a neural network trained on Amharic handwriting, and checks the result against a dictionary of {" "}560,000 Amharic words. Anything uncertain is highlighted for you to review.
          </p>
          <p className="mt-4"><Link href="/about" className="font-medium text-ink underline underline-offset-4">Read the full abstract, method and results</Link></p>
        </div>
      </section>
    </div>
  );
}
