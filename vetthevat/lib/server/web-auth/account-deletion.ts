// "Delete my account" (required by the App Store and Google Play).
//
// Straight away, in one transaction: the password is checked again, every device is signed out,
// the person is taken off every team, the companies they own are closed (every member suspended),
// and their name, email and password are wiped so they can never sign in again. The email address is
// freed, so the same person may register again later.
//
// The user row itself stays (as "Deleted user"): about 90 tables point to it, such as who created an
// invoice. The closed companies' records are erased for good by the operator script
// scripts/purge-deleted-accounts.cjs, within 30 days (the audit entry below lists them).
import { ApiError, objectBody } from "@/lib/server/api-v1";
import { passwordMatches } from "@/lib/server/web-auth/crypto";
import { throttle } from "@/lib/server/web-auth/core";
import type { WebAuthServices } from "@/lib/server/web-auth/runtime";
import type { Principal } from "@/lib/server/web-auth/store";

export const PURGE_AFTER_DAYS = 30;
const PAID = ["active", "trialing", "past_due"];

// accounts: the person's own billing accounts (as on the Subscription page).
export async function deleteOwnAccount(body: unknown, s: WebAuthServices, p: Principal, accounts: { subscription_status?: string | null }[]) {
  const value = objectBody(body, ["password", "confirm"]);
  if (value.confirm !== "DELETE") throw new ApiError(400, "INVALID_REQUEST", "Type DELETE to confirm.");
  if (typeof value.password !== "string" || !value.password || value.password.length > 128) throw new ApiError(400, "INVALID_REQUEST", "Enter your password.");
  await throttle(s, "account-delete", p.userId);
  // A paid plan would keep charging: it must be cancelled first (Stripe portal on the Subscription page).
  if (accounts.some(account => PAID.includes(account.subscription_status ?? ""))) throw new ApiError(409, "CONFLICT", "Cancel your subscription on the Subscription page first, then delete your account.");
  const password = value.password;
  return s.store.transaction(async sql => {
    const user = (await sql.query("SELECT id,password_hash FROM web_auth.users WHERE id=$1 AND status='active' FOR UPDATE", [p.userId])).rows[0];
    const session = (await sql.query("SELECT id FROM web_auth.sessions WHERE id=$1 AND user_id=$2 AND token_hash=$3 AND revoked_at IS NULL AND expires_at>now() FOR UPDATE", [p.sessionId, p.userId, p.tokenHash])).rows[0];
    if (!user || !session) throw new ApiError(401, "UNAUTHENTICATED", "Sign in again before deleting your account.");
    if (!await passwordMatches(String(user.password_hash), password)) throw new ApiError(403, "FORBIDDEN", "The password is incorrect.");
    const owned = (await sql.query<{ id: string }>("SELECT id FROM web_auth.companies WHERE owner_id=$1 ORDER BY created_at", [p.userId])).rows.map(row => row.id);
    // Closed companies: nobody can open them any more. Other teams: this person is taken off.
    await sql.query("UPDATE web_auth.company_memberships SET status='suspended' WHERE user_id=$1 OR company_id=ANY($2::uuid[])", [p.userId, owned]);
    await sql.query("UPDATE web_auth.sessions SET revoked_at=coalesce(revoked_at,now()) WHERE user_id=$1", [p.userId]);
    await sql.query("UPDATE web_auth.password_reset_tokens SET used_at=coalesce(used_at,now()) WHERE user_id=$1", [p.userId]);
    await sql.query("UPDATE web_auth.notification_outbox SET state='review' WHERE user_id=$1 AND state='pending'", [p.userId]);
    // An address that can never receive mail (.invalid) and an unusable password.
    await sql.query("UPDATE web_auth.users SET status='disabled', full_name='Deleted user', email='deleted-'||replace(id::text,'-','')||'@deleted.invalid', password_hash='$argon2id$deleted-account', updated_at=now() WHERE id=$1", [p.userId]);
    const purgeAfter = new Date(Date.now() + PURGE_AFTER_DAYS * 86400000).toISOString();
    await s.store.audit(sql, p.userId, "auth.account.deleted", { companies: owned, purgeAfter });
    return { deleted: true, closedCompanies: owned.length, purgeAfter };
  });
}
