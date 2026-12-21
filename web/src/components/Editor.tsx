"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { DEFAULT_THRESHOLD, REVIEW_LEVELS, wordsToText, type Word } from "@/lib/text";

type Page = { id: number; number: number; width: number; height: number; words: Word[] };

export default function Editor({ id, title, pages: initial }: { id: number; title: string; pages: Page[] }) {
  const router = useRouter();
  const [pages, setPages] = useState(initial);
  const [current, setCurrent] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [view, setView] = useState<"words" | "text">("words");
  const [dirty, setDirty] = useState<Set<number>>(new Set());
  const [status, setStatus] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [UNSURE, setThreshold] = useState(DEFAULT_THRESHOLD);

  useEffect(() => {
    try { const v = Number(localStorage.getItem("fidelscan-review")); if (REVIEW_LEVELS.some((l) => l.threshold === v)) setThreshold(v); } catch {}
  }, []);
  function chooseLevel(v: number) {
    setThreshold(v);
    try { localStorage.setItem("fidelscan-review", String(v)); } catch {}
  }
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  const scroller = useRef<HTMLDivElement>(null);
  const img = useRef<HTMLImageElement>(null);
  const page = pages[current];
  const unsure = page.words.filter((w) => w.confidence < UNSURE).length;
  const text = wordsToText(page.words);

  const save = useCallback(async () => {
    if (!dirty.size) return;
    setStatus("Saving…");
    try {
      for (const p of pages.filter((p) => dirty.has(p.id))) {
        const res = await fetch(`/api/pages/${p.id}`, {
          method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ words: p.words }),
        });
        if (!res.ok) throw new Error();
      }
      setDirty(new Set());
      setStatus("Saved");
    } catch {
      setStatus("Couldn't save. Check your connection and try again.");
    }
  }, [dirty, pages]);

  useEffect(() => {
    if (!dirty.size) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    const key = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key === "s") { e.preventDefault(); save(); } };
    window.addEventListener("beforeunload", warn);
    window.addEventListener("keydown", key);
    return () => { window.removeEventListener("beforeunload", warn); window.removeEventListener("keydown", key); };
  }, [dirty, save]);

  // keep the selected word's box in view inside the scan panel
  useEffect(() => {
    const box = selected === null ? null : page.words[selected]?.box;
    const el = scroller.current, im = img.current;
    if (!box || !el || !im) return;
    const y = ((box[1] + box[3]) / 2 / page.height) * im.clientHeight;
    el.scrollTo({ top: y - el.clientHeight / 2, behavior: "smooth" });
  }, [selected, page]);

  function update(i: number, patch: Partial<Word>) {
    setPages((ps) => ps.map((p, pi) => pi !== current ? p : { ...p, words: p.words.map((w, wi) => wi === i ? { ...w, ...patch } : w) }));
    setDirty((d) => new Set(d).add(page.id));
    setStatus("");
  }

  function focusWord(i: number) { inputs.current[i]?.focus(); inputs.current[i]?.select(); }

  function nextToCheck() {
    const n = page.words.length;
    for (let k = 1; k <= n; k++) {
      const i = ((selected ?? -1) + k) % n;
      if (page.words[i].confidence < UNSURE) { setView("words"); return focusWord(i); }
    }
  }

  async function copy() {
    try { await navigator.clipboard.writeText(text); setStatus("Copied the text"); } catch { setStatus("Couldn't copy. Select the text and copy it yourself."); }
  }

  async function remove() {
    const res = await fetch(`/api/documents/${id}`, { method: "DELETE" });
    if (res.ok) { router.push("/"); router.refresh(); } else setStatus("Couldn't delete. Try again.");
  }

  const lines = new Map<number, [Word, number][]>();
  page.words.forEach((w, i) => lines.set(w.line, [...(lines.get(w.line) ?? []), [w, i]]));
  const btn = "rounded-md border border-line bg-surface px-3 py-1.5 text-sm font-medium hover:border-ink disabled:opacity-40 disabled:hover:border-line";

  return (
    <div>
      <Link href="/" className="text-sm text-ink-2 hover:text-ink">All documents</Link>
      <div className="mt-2 mb-6 flex flex-wrap items-center gap-2">
        <h1 className="mr-auto min-w-0 truncate text-3xl font-semibold tracking-tight">{title}</h1>
        <span className="text-sm text-ink-2" aria-live="polite">{status}</span>
        <button onClick={save} disabled={!dirty.size} className="rounded-md bg-ink px-4 py-1.5 text-sm font-semibold text-paper disabled:opacity-40">Save</button>
        {dirty.size ? <span className="text-sm text-ink-2">Save to export</span> : (
          <>
            <a className={btn} href={`/api/documents/${id}/export`}>Word</a>
            <Link className={btn} href={`/documents/${id}/print`}>PDF</Link>
          </>
        )}
        {confirmDelete ? (
          <span className="flex items-center gap-2 text-sm">
            Delete this document?
            <button onClick={remove} className="rounded-md bg-pencil px-3 py-1.5 font-semibold text-paper">Yes, delete</button>
            <button onClick={() => setConfirmDelete(false)} className={btn}>Keep it</button>
          </span>
        ) : <button onClick={() => setConfirmDelete(true)} className={btn}>Delete</button>}
      </div>

      {pages.length > 1 && (
        <div role="tablist" aria-label="Pages" className="mb-4 flex flex-wrap gap-1">
          {pages.map((p, i) => (
            <button key={p.id} role="tab" aria-selected={i === current} onClick={() => { setCurrent(i); setSelected(null); }}
              className={`rounded-md px-3 py-1 text-sm font-medium ${i === current ? "bg-ink text-paper" : "border border-line bg-surface"}`}>Page {p.number}</button>
          ))}
        </div>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <div ref={scroller} className="max-h-[70vh] overflow-auto rounded-sm border border-line bg-white lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)]">
          <div className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img ref={img} src={`/api/pages/${page.id}/image`} alt={`Page ${page.number} of ${title}`} className="block w-full" />
            <svg viewBox={`0 0 ${page.width} ${page.height}`} className="absolute inset-0 h-full w-full" aria-hidden>
              {page.words.map((w, i) => {
                const on = selected === i || hover === i, flag = w.confidence < UNSURE;
                return (
                  <rect key={i} x={w.box[0] - 2} y={w.box[1] - 2} width={w.box[2] - w.box[0] + 4} height={w.box[3] - w.box[1] + 4}
                    onClick={() => focusWord(i)} vectorEffect="non-scaling-stroke" strokeWidth={on ? 3 : 1.5}
                    fill={on ? "rgb(255 225 122 / .55)" : flag ? "rgb(255 225 122 / .32)" : "transparent"}
                    stroke={on ? "#c8372d" : flag ? "rgb(200 55 45 / .55)" : "transparent"} className="cursor-pointer" />
                );
              })}
            </svg>
          </div>
        </div>

        <section aria-label="Recognized text">
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <div role="tablist" aria-label="View" className="inline-flex rounded-md border border-line bg-surface p-0.5 text-sm">
              {([["words", "Check words"], ["text", "Plain text"]] as const).map(([v, label]) => (
                <button key={v} role="tab" aria-selected={view === v} onClick={() => setView(v)}
                  className={`rounded px-3 py-1 font-medium ${view === v ? "bg-ink text-paper" : "text-ink-2 hover:text-ink"}`}>{label}</button>
              ))}
            </div>
            <span className="ml-auto flex gap-2">
              {unsure > 0 && <button onClick={nextToCheck} className={btn}>Next to check</button>}
              <button onClick={copy} disabled={!text} className={btn}>Copy text</button>
            </span>
          </div>

          {page.words.length > 0 && (
            <p className="mb-3 text-sm text-ink-2">
              {unsure === 0 ? "Every word is checked." : <><mark>{unsure} to check</mark> of {page.words.length} words.</>}{" "}
              <label className="ml-1">Highlight{" "}
                <select value={UNSURE} onChange={(e) => chooseLevel(Number(e.target.value))}
                  title={REVIEW_LEVELS.find((l) => l.threshold === UNSURE)?.hint}
                  className="rounded border border-line bg-surface px-1.5 py-0.5 text-ink">
                  {REVIEW_LEVELS.map((l) => <option key={l.id} value={l.threshold} title={l.hint}>{l.label}</option>)}
                </select>
              </label>
            </p>
          )}
          {!page.words.length ? (
            <p className="border-t border-line pt-4 text-ink-2">No text was found on this page. Try a sharper, evenly lit photo, or switch between handwritten and printed.</p>
          ) : view === "text" ? (
            <p className="geez whitespace-pre-wrap border-t border-line pt-4 text-[1.2rem]">{text}</p>
          ) : (
            <>
              <p className="mb-3 text-sm text-ink-2">Edit any word. Press Enter to confirm it and move to the next one.</p>
              <div className="space-y-1 border-t border-line pt-3">
                {[...lines.entries()].map(([line, words]) => (
                  <div key={line} className="flex flex-wrap gap-1">
                    {words.map(([w, i]) => (
                      <input key={`${page.id}-${i}`} ref={(el) => { inputs.current[i] = el; }} value={w.text} dir="auto"
                        onChange={(e) => update(i, { text: e.target.value, confidence: 1 })}
                        onFocus={() => setSelected(i)} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}
                        onKeyDown={(e) => {
                          if (e.key !== "Enter") return;
                          e.preventDefault();
                          if (w.confidence < UNSURE) update(i, { confidence: 1 });
                          focusWord(Math.min(Math.max(i + (e.shiftKey ? -1 : 1), 0), page.words.length - 1));
                        }}
                        aria-label={`Word ${i + 1}${w.confidence < UNSURE ? ", needs a check" : ""}`}
                        title={`${Math.round(w.confidence * 100)}% sure`}
                        style={{ width: `${Math.max(w.text.length, 1) * 1.05 + 1.4}em` }}
                        className={`geez rounded-sm border px-1.5 text-[1.1rem] leading-9 outline-none focus:border-ink ${w.confidence < UNSURE ? "border-pencil/50 bg-mark" : "border-transparent bg-ink/[.04] hover:border-line"}`} />
                    ))}
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
