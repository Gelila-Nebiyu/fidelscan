"use client";

export default function PrintButton() {
  return (
    <button onClick={() => window.print()}
      className="rounded-md bg-ink px-4 py-1.5 text-sm font-semibold text-paper print:hidden">
      Save as PDF
    </button>
  );
}
