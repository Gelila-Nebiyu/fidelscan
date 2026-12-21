"use client";

import { useState } from "react";
import specimenData from "@/lib/specimen.json";
import { DEFAULT_THRESHOLD, type Word } from "@/lib/text";

const specimen = specimenData as { width: number; height: number; words: Word[] };

const UNSURE = DEFAULT_THRESHOLD;

/** A real scan next to the text FidelScan read from it. Hover a word to find it on the page. */
export default function Specimen() {
  const [hover, setHover] = useState<number | null>(null);
  const { width, height, words } = specimen;
  if (!words.length) return null;
  const unsure = words.filter((w) => w.confidence < UNSURE).length;
  return (
    <figure className="min-w-0">
      <div className="relative overflow-hidden rounded-sm border border-line bg-white">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/specimen.jpg" alt="A line of handwritten Amharic" className="block w-full" />
        <svg viewBox={`0 0 ${width} ${height}`} className="absolute inset-0 h-full w-full" aria-hidden>
          {words.map((w, i) => (
            <rect key={i} x={w.box[0] - 2} y={w.box[1] - 2} width={w.box[2] - w.box[0] + 4} height={w.box[3] - w.box[1] + 4}
              fill={hover === i ? "rgb(255 225 122 / .55)" : "transparent"}
              stroke={hover === i ? "#c8372d" : "transparent"} strokeWidth="2" vectorEffect="non-scaling-stroke" />
          ))}
        </svg>
      </div>
      <div className="geez mt-3 rounded-sm border border-line bg-surface px-5 py-4 text-[1.2rem]">
        {words.map((w, i) => (
          <span key={i}>
            {i > 0 && w.line !== words[i - 1].line && <br />}
            <span onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}
              className={`cursor-default ${w.confidence < UNSURE ? "rounded-sm bg-mark underline decoration-pencil decoration-wavy underline-offset-4" : ""}`}>
            {w.text}{" "}
            </span>
          </span>
        ))}
      </div>
      <figcaption className="mt-3 text-sm text-ink-2">
        Real output on a page from the project&apos;s test images. {unsure > 0 ? `The highlighted ${unsure === 1 ? "word is" : "words are"} ones the model wasn't sure about; you'd check ${unsure === 1 ? "it" : "them"} in the editor.` : "Hover a word to see where it came from."}
      </figcaption>
    </figure>
  );
}
