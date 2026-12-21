"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

const SAMPLES = [
  { label: "Handwritten page", file: "handwritten-page.jpg", mode: "handwritten" },
  { label: "Printed text", file: "printed.png", mode: "printed" },
];

export default function Upload() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState("handwritten");
  const [busy, setBusy] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [error, setError] = useState("");
  const [over, setOver] = useState(false);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  async function send(file: File | undefined, useMode = mode) {
    if (!file || busy) return;
    setError("");
    setBusy(file);
    setPreview(file.type.startsWith("image/") ? URL.createObjectURL(file) : "");
    const body = new FormData();
    body.set("file", file);
    body.set("mode", useMode);
    try {
      const res = await fetch("/api/documents", { method: "POST", body });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Something went wrong. Try again.");
      router.push(`/documents/${data.id}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(null);
      setPreview("");
    }
  }

  async function sample(s: (typeof SAMPLES)[number]) {
    setMode(s.mode);
    const blob = await (await fetch(`/samples/${s.file}`)).blob();
    send(new File([blob], s.file, { type: blob.type }), s.mode);
  }

  return (
    <div className="mt-8">
      <div role="radiogroup" aria-label="Type of text" className="mb-3 inline-flex rounded-md border border-line bg-surface p-0.5 text-sm">
        {[["handwritten", "Handwritten"], ["printed", "Printed"]].map(([m, label]) => (
          <button key={m} role="radio" aria-checked={mode === m} onClick={() => setMode(m)} disabled={!!busy}
            className={`rounded px-4 py-1.5 font-medium transition-colors ${mode === m ? "bg-ink text-paper" : "text-ink-2 hover:text-ink"}`}>
            {label}
          </button>
        ))}
      </div>

      {busy ? (
        <div className="ruled flex items-center gap-5 rounded-md border border-line px-5 py-[34px]" role="status">
          {preview && (
            <div className="relative h-28 w-24 shrink-0 overflow-hidden rounded-sm border border-line bg-paper">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={preview} alt="" className="h-full w-full object-cover object-top" />
              <span className="sweep" />
            </div>
          )}
          <div className="min-w-0">
            <p className="truncate font-semibold" style={{ lineHeight: "34px" }}>Reading {busy.name}</p>
            <p className="text-sm text-ink-2" style={{ lineHeight: "34px" }}>A full page takes 10 to 30 seconds. Stay on this page.</p>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => input.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); send(e.dataTransfer.files[0]); }}
          className={`ruled block w-full rounded-md border px-6 py-[34px] text-left transition-colors ${over ? "border-ink ring-2 ring-ink" : "border-line hover:border-ink"}`}>
          <span className="block text-xl font-semibold tracking-tight" style={{ lineHeight: "34px" }}>Drop a photo or PDF here</span>
          <span className="block text-ink-2">or click to choose. JPG, PNG, WebP or PDF, up to 15 MB.</span>
        </button>
      )}
      <input ref={input} type="file" hidden accept="image/jpeg,image/png,image/webp,application/pdf"
        onChange={(e) => { send(e.target.files?.[0]); e.target.value = ""; }} />

      {!busy && (
        <p className="mt-4 text-sm text-ink-2">
          No file handy? Try a sample:{" "}
          {SAMPLES.map((s, i) => (
            <span key={s.file}>
              {i > 0 && " or "}
              <button onClick={() => sample(s)} className="font-medium text-ink underline decoration-line underline-offset-4 hover:decoration-ink">{s.label}</button>
            </span>
          ))}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-4 rounded-md border border-pencil/40 px-3 py-2 text-sm text-pencil">{error}</p>
      )}
    </div>
  );
}
