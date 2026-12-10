import type { Metadata } from "next";
import Link from "next/link";
import { PublicShell } from "@/components/public-shell";

export const metadata: Metadata = { title: "Delete your account · VET THE VAT", description: "How to delete your VET THE VAT account and what happens to your data." };

// Public page for deleting an account (Google Play requires a web link, Apple an in-app option).
// ?done=1: shown straight after an account has been deleted in the app.
export default async function DeleteAccountPage({ searchParams }: { searchParams: Promise<{ done?: string }> }) {
  const done = (await searchParams).done === "1";
  return <PublicShell><main className="container-page max-w-3xl py-12 sm:py-20">
    {done ? <div role="status" className="mb-10 rounded-2xl border border-emerald-200 bg-emerald-50 p-6">
      <h1 className="text-3xl font-bold">Your account has been deleted</h1>
      <p className="mt-2 text-sm leading-7 text-slate-700">You have been signed out on every device. Your name, email address and password have been removed, and the records of companies you owned will be permanently erased within 30 days. Thank you for using VET THE VAT.</p>
      <Link href="/" className="mt-4 inline-block text-sm font-semibold text-[#0F7A3A] underline">Back to the home page</Link>
    </div> : <h1 className="text-4xl font-bold">Delete your VET THE VAT account</h1>}
    <section className="space-y-8 text-sm leading-7 text-muted">
      <div><h2 className="text-xl font-bold text-ink">Delete it yourself (quickest)</h2>
        <ol className="mt-2 list-decimal space-y-1 pl-5">
          <li><Link href="/login" className="font-semibold text-[#0F7A3A] underline">Sign in</Link> on the website or in the VET THE VAT app.</li>
          <li>Open <strong>Settings</strong> (account and security).</li>
          <li>At the bottom, choose <strong>Delete my account</strong>, enter your password and type DELETE to confirm.</li>
        </ol>
        <p className="mt-2">If you pay for a plan, cancel it on the <strong>Subscription</strong> page first, so you are not charged again.</p></div>
      <div><h2 className="text-xl font-bold text-ink">Can&apos;t sign in?</h2>
        <p>Email <a className="font-semibold text-[#0F7A3A] underline" href="mailto:admin@vetthevat.com?subject=Delete%20my%20account">admin@vetthevat.com</a> from the email address of your account, with the subject “Delete my account”. We will confirm it is you and delete the account within 30 days.</p></div>
      <div><h2 className="text-xl font-bold text-ink">What is deleted</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li><strong>Straight away:</strong> your name, email address and password. You are signed out on every device and removed from every team.</li>
          <li><strong>Within 30 days:</strong> everything in companies you own: invoices, receipts, scanned documents, suppliers, VAT reports, bank matching and orders. These companies are closed for all their team members straight away.</li>
          <li>Companies owned by someone else keep their own records, as they belong to that business.</li>
        </ul></div>
      <div><h2 className="text-xl font-bold text-ink">What may be kept</h2>
        <p>A record that the account was deleted, security logs that no longer show your name or email address, and payment records for plans you paid for, which tax and accounting law requires us to keep.</p></div>
      <div><h2 className="text-xl font-bold text-ink">Keep a copy first</h2>
        <p>Deletion cannot be undone. Before deleting, download your records to Excel or PDF from the Reports page.</p></div>
    </section>
  </main></PublicShell>;
}
