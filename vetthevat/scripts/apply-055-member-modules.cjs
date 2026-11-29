#!/usr/bin/env node
// Applies migration 055 (team member access: VAT, ORS or both) in ONE transaction.
// Rehearsal by default (ROLLBACK); pass --apply to COMMIT.
const fs = require("node:fs"), path = require("node:path");
const { Client } = require("pg");
const root = path.resolve(__dirname, "..");
const env = { ...process.env };
for (const line of fs.readFileSync(path.join(root, ".env.local"), "utf8").split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/); if (m && env[m[1]] === undefined) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
}
const apply = process.argv.includes("--apply");
(async () => {
  const db = new Client({ connectionString: env.MIGRATION_DATABASE_URL || env.DATABASE_URL }); await db.connect();
  await db.query("BEGIN");
  try {
    await db.query(fs.readFileSync(path.join(root, "database/migrations/saas/055_member_modules.sql"), "utf8"));
    const columns = (await db.query("SELECT table_schema||'.'||table_name AS t FROM information_schema.columns WHERE column_name='modules' AND ((table_schema='web_auth' AND table_name='company_memberships') OR (table_schema='saas' AND table_name='team_invitations'))")).rows.map(r => r.t);
    const functions = (await db.query("SELECT proname FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='saas' AND proname IN ('set_team_invitation_modules','change_team_member_modules','member_modules')")).rows.map(r => r.proname);
    const members = (await db.query("SELECT count(*)::int AS all, count(*) FILTER (WHERE modules=ARRAY['vat','ors']::text[])::int AS both FROM web_auth.company_memberships")).rows[0];
    console.log("modules column on:", columns.sort().join(", "));
    console.log("new functions:", functions.sort().join(", "));
    console.log(`members: ${members.all}, with VAT + ORS: ${members.both}`);
    if (columns.length !== 2 || functions.length !== 3 || members.all !== members.both) throw new Error("Migration check failed");
    const accept = (await db.query("SELECT pg_get_functiondef('saas.accept_team(text,character)'::regprocedure) AS d")).rows[0].d;
    if (!accept.includes("candidate.modules")) throw new Error("accept_team was not updated");
    await db.query(apply ? "COMMIT" : "ROLLBACK");
    console.log(apply ? "COMMITTED" : "Rehearsal OK, rolled back. Re-run with --apply.");
  } catch (error) { await db.query("ROLLBACK").catch(() => {}); console.error("FAILED, rolled back:", error.message); process.exitCode = 1; }
  finally { await db.end(); }
})();
