import "@fontsource-variable/bricolage-grotesque";
import "@fontsource/noto-serif-ethiopic/400.css";
import "@fontsource/noto-serif-ethiopic/600.css";
import "@fontsource/noto-sans-ethiopic/400.css";
import "./globals.css";
import Link from "next/link";

export const metadata = {
  title: "FidelScan: Amharic OCR",
  description: "Turn photos of handwritten and printed Amharic into text you can edit, search and export.",
};

const nav = [["Scan", "/"], ["Library", "/#library"], ["About", "/about"]];

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen">
        <header className="border-b border-line print:hidden">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
            <Link href="/" className="flex items-center gap-2.5 font-semibold tracking-tight">
              <span className="geez grid h-8 w-8 place-items-center rounded-md bg-ink pb-0.5 text-lg leading-none text-mark">ፊ</span>
              <span className="text-lg">FidelScan</span>
            </Link>
            <nav className="flex gap-1 text-sm">
              {nav.map(([label, href]) => (
                <Link key={href} href={href} className="rounded-md px-3 py-1.5 text-ink-2 hover:bg-ink/5 hover:text-ink">{label}</Link>
              ))}
            </nav>
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-5 py-10 print:p-0">{children}</main>
        <footer className="mx-auto max-w-6xl px-5 pb-10 text-sm text-ink-2 print:hidden">
          <p className="border-t border-line pt-6">Reads Amharic with models trained in the EAII Amharic OCR project. Your documents stay in your own database.</p>
        </footer>
      </body>
    </html>
  );
}
