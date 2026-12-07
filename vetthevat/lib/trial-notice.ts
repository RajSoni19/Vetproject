// Plain-words explanation when a company cannot add or save records because its free trial has
// ended (and nothing has been paid). Read from the signed-in owner's billing accounts; a team member
// who is not the owner gets the general explanation instead. One request per page load.
import { ukDate } from "@/lib/uk-date";

type Account = { subscription_status: string | null; trial_status: string | null; trial_expires_at: string | null };
const PAID = ["active", "trialing", "past_due"];

let pending: Promise<string | null> | null = null;

// The date the trial ended (DD/MM/YYYY), or null when a trial has not ended or a plan is paid.
export function trialEndedOn(): Promise<string | null> {
  pending ??= fetch("/api/account/billing", { cache: "no-store", credentials: "same-origin", signal: AbortSignal.timeout(15000) })
    .then(response => response.ok ? response.json() : null)
    .then((body: { accounts?: Account[] } | null) => {
      const accounts = body?.accounts ?? [];
      if (!accounts.length || accounts.some(account => PAID.includes(account.subscription_status ?? ""))) return null;
      const ended = accounts.find(account => account.trial_status === "expired" || (account.trial_expires_at && Date.parse(account.trial_expires_at) < Date.now()));
      return ended ? ukDate(ended.trial_expires_at ?? "").split(",")[0] || "recently" : null;
    })
    .catch(() => { pending = null; return null; });
  return pending;
}

export const trialEndedMessage = (endedOn: string) =>
  `Your free trial ended on ${endedOn}. You can still view your invoices and reports, but uploading, scanning and saving new invoices is paused until you choose a plan.`;

export const cannotAddMessage =
  "You can't add invoices for this company right now. Either the company's free trial or subscription has ended, or your role in the team doesn't allow adding invoices. Ask the company owner.";
