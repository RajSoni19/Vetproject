"use client";
// Settings: "Delete my account" (required by the App Store and Google Play). Asks for the password
// and the word DELETE, explains exactly what happens, then signs out and shows the confirmation page.
import { useRef, useState } from "react";
import Link from "next/link";
import { Trash2 } from "lucide-react";
import { PasswordInput } from "@/components/password-input";
import { Button } from "@/components/ui/button";

export function AccountDeletion() {
  const [open, setOpen] = useState(false), [error, setError] = useState(""), [busy, setBusy] = useState(false), [confirm, setConfirm] = useState("");
  const pending = useRef(false);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    const password = String(new FormData(event.currentTarget).get("password") ?? "");
    if (confirm.trim() !== "DELETE") { setError("Type DELETE in capital letters to confirm."); return; }
    pending.current = true; setBusy(true); setError("");
    try {
      const session = await fetch("/api/auth/session", { cache: "no-store", credentials: "same-origin", signal: AbortSignal.timeout(15000) });
      if (!session.ok) throw new Error("Please sign in again, then delete your account.");
      const { csrfToken } = await session.json();
      const response = await fetch("/api/account/delete", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json", "x-csrf-token": csrfToken }, body: JSON.stringify({ password, confirm: "DELETE" }), signal: AbortSignal.timeout(30000) });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.error?.message ?? "Your account could not be deleted. Please try again.");
      try { window.localStorage.clear(); window.sessionStorage.clear(); } catch { /* storage blocked */ }
      window.location.replace("/delete-account?done=1");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Your account could not be deleted. Please try again."); }
    finally { pending.current = false; setBusy(false); }
  }
  return <section>
    <h3 className="font-semibold text-red-800">Delete my account</h3>
    <p className="mt-2 text-sm leading-6 text-muted">Permanently delete your VET THE VAT account. This cannot be undone.</p>
    {!open ? <Button type="button" variant="outline" className="mt-4 border-red-300 text-red-700 hover:border-red-500 hover:text-red-800" onClick={() => setOpen(true)}><Trash2 className="h-4 w-4" />Delete my account</Button>
      : <form onSubmit={submit} className="mt-4 grid max-w-lg gap-4 rounded-xl border border-red-200 bg-red-50 p-4">
        <div className="text-sm leading-6 text-red-950">
          <p className="font-semibold">What happens when you delete your account</p>
          <ul className="mt-1 list-disc pl-5">
            <li>You are signed out on every device and can no longer sign in.</li>
            <li>Your name, email address and password are removed straight away.</li>
            <li>Companies you own are closed for everyone in their team, and all their invoices, documents, reports and orders are permanently erased within 30 days.</li>
            <li>You are removed from other companies&apos; teams. Their own records stay with them.</li>
          </ul>
          <p className="mt-2">Want to keep your records? <strong>Download them to Excel or PDF first</strong> (Reports page). If you pay for a plan, cancel it on the <Link href="/app/subscription" className="font-semibold underline">Subscription</Link> page first.</p>
        </div>
        <label className="grid gap-2 text-sm font-semibold">Your password
          <PasswordInput name="password" required autoComplete="current-password" maxLength={128} disabled={busy} className="field-control" /></label>
        <label className="grid gap-2 text-sm font-semibold">Type DELETE to confirm
          <input value={confirm} onChange={e => setConfirm(e.target.value)} required autoComplete="off" spellCheck={false} disabled={busy} className="field-control" placeholder="DELETE" /></label>
        {error ? <p role="alert" className="text-sm font-semibold text-red-800">{error}</p> : null}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={busy || confirm.trim() !== "DELETE"} className="bg-red-700 hover:bg-red-800"><Trash2 className="h-4 w-4" />{busy ? "Deleting…" : "Permanently delete my account"}</Button>
          <Button type="button" variant="outline" disabled={busy} onClick={() => { setOpen(false); setError(""); setConfirm(""); }}>Cancel</Button>
        </div>
      </form>}
  </section>;
}
