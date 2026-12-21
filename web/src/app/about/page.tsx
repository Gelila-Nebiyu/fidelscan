import Link from "next/link";
import { RESULTS } from "@/lib/results";

export const metadata = { title: "About FidelScan" };

const steps = [
  ["Even out the lighting", "Phone photos are rarely evenly lit. The page is flattened against its own paper brightness before it is turned black and white, so dim photos don't come out solid black."],
  ["Find the words", "A YOLO object detector draws a box around every word, and the boxes are ordered into lines, left to right and top to bottom."],
  ["Read each word", "A convolutional and recurrent network (CRNN) trained with CTC loss reads each cropped word, one letter at a time, and keeps several candidate readings."],
  ["Check against a dictionary", "When two readings are almost equally likely, the one that is a real Amharic word wins. This helps when a look-alike letter would turn a word into a non-word, but it can't choose between two valid spellings."],
  ["Flag what's uncertain", "Every word gets a confidence score, and the less sure the model is, the more likely the word is wrong. Uncertain words are highlighted in the editor, so a person checks those instead of rereading the whole page. A setting chooses how careful to be: more highlights catch more mistakes but mean more checking."],
];

export default function About() {
  return (
    <article className="mx-auto max-w-[68ch]">
      <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">About FidelScan</h1>

      <h2 className="mt-12 text-2xl font-semibold tracking-tight">Abstract</h2>
      <div className="mt-3 space-y-4 text-lg leading-relaxed">
        <p>
          Amharic is the working language of Ethiopia and is written in the Ge&apos;ez script (fidel), which has more than 260 distinct letters. Mainstream OCR handles it poorly, and handwriting barely at all, so documents such as letters, class notes and forms stay locked in photographs.
        </p>
        <p>
          FidelScan is a web application that turns photographs and PDFs of Amharic documents into text that can be edited, searched and exported. A YOLO detector locates each word, a CRNN trained with CTC loss reads it, and a {RESULTS.dictionaryWords}-word dictionary helps choose between look-alike letters. Words the system is unsure about are highlighted beside the original image so a person can correct them quickly. Corrected documents can be searched in Amharic or English and exported to Word or PDF.
        </p>
        <p>
          On {RESULTS.testWords.toLocaleString()} handwritten words held out from training, the recognizer reads {RESULTS.charAccuracy} of characters and {RESULTS.wordAccuracy} of whole words correctly. On words it never saw during training, word accuracy is {RESULTS.unseenWordAccuracy}.
        </p>
      </div>

      <h2 className="mt-14 text-2xl font-semibold tracking-tight">How a page is read</h2>
      <ol className="mt-4 border-t border-line">
        {steps.map(([title, body], i) => (
          <li key={title} className="grid grid-cols-[2rem_1fr] gap-3 border-b border-line py-4">
            <span className="font-semibold text-ink-2">{i + 1}</span>
            <div>
              <h3 className="font-semibold">{title}</h3>
              <p className="mt-1 text-ink-2">{body}</p>
            </div>
          </li>
        ))}
      </ol>
      <p className="mt-4 text-ink-2">Printed text skips the word detector and the neural network and uses Tesseract&apos;s Amharic model instead.</p>

      <h2 className="mt-14 text-2xl font-semibold tracking-tight">Limits to know about</h2>
      <ul className="mt-3 list-disc space-y-2 pl-5 text-ink-2">
        <li>The handwriting model was trained on one set of writers. Very different handwriting, slanted pages and ruled notebooks produce more errors.</li>
        <li>The accuracy figures are for single words that have already been cut out. A full page also depends on finding every word, so expect to review some of it.</li>
        <li>There are no user accounts. Run it on your own computer, and add sign-in before putting it on the internet.</li>
      </ul>

      <h2 className="mt-14 text-2xl font-semibold tracking-tight">Built with</h2>
      <p className="mt-3 text-ink-2">
        Next.js, TypeScript and Tailwind for the interface; PostgreSQL for storage; FastAPI, OpenCV and ONNX Runtime for the reading service. The models come from the EAII Amharic OCR project and were improved with extra training for this app.
      </p>
      <p className="mt-10"><Link href="/" className="font-medium underline underline-offset-4">Back to scanning</Link></p>
    </article>
  );
}
