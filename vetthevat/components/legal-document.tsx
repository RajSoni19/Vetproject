import Link from "next/link";
import { PublicShell } from "@/components/public-shell";

// A paragraph is a string; a bulleted list is an array of strings.
export type LegalSection = { id: string; title: string; body: (string | string[])[] };

// Long legal pages (privacy policy, terms): title, date, contents list, numbered sections.
export function LegalDocument({ title, updated, intro, sections }: { title: string; updated: string; intro: string[]; sections: LegalSection[] }) {
  return <PublicShell><main className="container-page max-w-3xl py-12 sm:py-20">
    <h1 className="text-4xl font-bold tracking-tight">{title}</h1>
    <p className="mt-2 text-sm text-muted">Last updated: {updated}</p>
    <div className="mt-6 space-y-3 text-sm leading-7 text-muted">{intro.map(text => <p key={text}>{text}</p>)}</div>
    <nav aria-label="Contents" className="mt-8 rounded-xl border border-line bg-white p-5">
      <p className="text-sm font-bold text-ink">Contents</p>
      <ol className="mt-2 grid gap-1 text-sm sm:grid-cols-2">{sections.map((section, index) => <li key={section.id}><a href={`#${section.id}`} className="text-[#0F7A3A] underline-offset-2 hover:underline">{index + 1}. {section.title}</a></li>)}</ol>
    </nav>
    <div className="mt-10 space-y-10 text-sm leading-7 text-muted">{sections.map((section, index) =>
      <section key={section.id} id={section.id} className="scroll-mt-24">
        <h2 className="text-xl font-bold text-ink">{index + 1}. {section.title}</h2>
        <div className="mt-2 space-y-3">{section.body.map((part, i) => Array.isArray(part)
          ? <ul key={i} className="list-disc space-y-1 pl-5">{part.map(item => <li key={item}>{item}</li>)}</ul>
          : <p key={i}>{part}</p>)}</div>
      </section>)}</div>
    <p className="mt-12 text-sm text-muted">See also: <Link href="/privacy" className="font-semibold text-[#0F7A3A] underline">Privacy policy</Link> · <Link href="/terms" className="font-semibold text-[#0F7A3A] underline">Terms and conditions</Link> · <Link href="/delete-account" className="font-semibold text-[#0F7A3A] underline">Delete your account</Link></p>
  </main></PublicShell>;
}
