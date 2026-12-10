// Permanently erases the companies of deleted accounts ("Delete my account" in Settings).
// When an account is deleted, its companies are closed straight away and listed in an
// "auth.account.deleted" audit entry with a purgeAfter date (30 days later). This script erases
// everything in those companies once that date has passed, after writing a JSON backup.
//
//   node scripts/purge-deleted-accounts.cjs            dry run: shows what would be erased, changes nothing
//   node scripts/purge-deleted-accounts.cjs commit     erases for real
//   add --now to include deletions whose 30 days have not passed yet (only if the person asked for it)
//
// Reads DATABASE_URL from .env.local. Run it from the project folder, by an operator, about once a week.
const fs = require("fs"), path = require("path");
const root = path.resolve(__dirname, "..");
const { Client } = require(path.join(root, "node_modules/pg"));
const env = { ...Object.fromEntries(fs.readFileSync(path.join(root, ".env.local"), "utf8").split(/\r?\n/).filter(l => /^[A-Z_0-9]+=/.test(l)).map(l => { const i = l.indexOf("="); return [l.slice(0, i), l.slice(i + 1).replace(/^["']|["']$/g, "")]; })), ...process.env };
const commit = process.argv.includes("commit"), now = process.argv.includes("--now");
const backupDir = path.join(process.env.USERPROFILE || process.env.HOME || root, "Documents", "vetthevat-backups");

(async () => {
  const db = new Client({ connectionString: env.DATABASE_URL }); await db.connect();
  // Deleted accounts whose companies have not been purged yet.
  const due = (await db.query(`SELECT d.id, d.actor_user_id, d.metadata, d.created_at FROM web_auth.audit_logs d
    WHERE d.action='auth.account.deleted' AND jsonb_array_length(coalesce(d.metadata->'companies','[]'::jsonb))>0
      AND ($1 OR (d.metadata->>'purgeAfter')::timestamptz <= now())
      AND NOT EXISTS (SELECT 1 FROM web_auth.audit_logs p WHERE p.action='auth.account.purged' AND p.metadata->>'deletion'=d.id::text)
    ORDER BY d.created_at`, [now])).rows;
  const ids = [...new Set(due.flatMap(row => row.metadata.companies))];
  const existing = ids.length ? (await db.query("SELECT id::text, name FROM web_auth.companies WHERE id::text=ANY($1)", [ids])).rows : [];
  console.log(`${due.length} deleted account(s) due; ${existing.length} company(ies) to erase${existing.length ? ": " + existing.map(c => c.name).join(", ") : ""}.`);
  if (!due.length) { await db.end(); return; }
  const IDS = existing.map(c => c.id);
  const tables = (await db.query(`SELECT c.table_schema s,c.table_name t,c.column_name col FROM information_schema.columns c JOIN information_schema.tables tb ON tb.table_schema=c.table_schema AND tb.table_name=c.table_name AND tb.table_type='BASE TABLE' WHERE c.column_name IN ('company_id','tenant_id') AND c.table_schema NOT IN ('pg_catalog','information_schema')`)).rows;
  const forced = (await db.query(`SELECT c.oid::regclass::text t FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE c.relforcerowsecurity AND c.relkind='r'`)).rows.map(r => r.t);
  const openAll = async () => { for (const t of forced) await db.query(`ALTER TABLE ${t} NO FORCE ROW LEVEL SECURITY`); };
  const closeAll = async () => { for (const t of forced) await db.query(`ALTER TABLE ${t} FORCE ROW LEVEL SECURITY`); };
  const count = async () => { let n = 0; for (const r of tables) n += Number((await db.query(`SELECT count(*) n FROM "${r.s}"."${r.t}" WHERE "${r.col}"::text=ANY($1)`, [IDS])).rows[0].n); return n + Number((await db.query("SELECT count(*) n FROM web_auth.companies WHERE id::text=ANY($1)", [IDS])).rows[0].n); };
  await db.query("BEGIN");
  try {
    await openAll();
    if (IDS.length) {
      // Backup first (inside the transaction, so it matches exactly what is erased).
      const backup = { takenAt: new Date().toISOString(), deletions: due.map(d => d.id), rows: { "web_auth.companies": (await db.query("SELECT * FROM web_auth.companies WHERE id::text=ANY($1)", [IDS])).rows } };
      for (const r of tables) { const rows = (await db.query(`SELECT * FROM "${r.s}"."${r.t}" WHERE "${r.col}"::text=ANY($1)`, [IDS])).rows; if (rows.length) backup.rows[`${r.s}.${r.t}`] = rows; }
      fs.mkdirSync(backupDir, { recursive: true });
      const file = path.join(backupDir, `purge-deleted-accounts-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.json`);
      fs.writeFileSync(file, JSON.stringify(backup)); console.log("backup:", file);
      console.log("rows before:", await count());
      for (const company of IDS) {
        await db.query("SELECT set_config('app.company_id',$1,true)", [company]);
        // The app's own erase functions: credit notes first, then invoices; then suppliers/customers.
        for (const { id } of (await db.query("SELECT id::text FROM business.invoices WHERE company_id=$1 ORDER BY (credit_for_id IS NULL), created_at", [company])).rows) await db.query("SELECT business.erase_invoice($1::uuid,$2::uuid)", [company, id]);
        for (const { id } of (await db.query("SELECT id::text FROM business.counterparties WHERE company_id=$1", [company])).rows) await db.query("SELECT business.erase_counterparty($1::uuid,$2::uuid)", [company, id]);
      }
      // Everything else. Protected tables (audit history, forced row-level security) are opened only
      // inside this transaction and closed again before it ends.
      const order = ["business.command_keys", "business.invoice_usage", "saas.audit_events", "saas.company_selections", "saas.company_profiles", "saas.idempotency_keys", "saas.notification_outbox", "saas.documents", "web_auth.audit_logs", "web_auth.company_memberships"];
      for (const t of [...order, ...tables.map(r => `${r.s}.${r.t}`).filter(t => !order.includes(t))]) {
        const r = tables.find(x => `${x.s}.${x.t}` === t); if (!r) continue;
        const n = Number((await db.query(`SELECT count(*) n FROM "${r.s}"."${r.t}" WHERE "${r.col}"::text=ANY($1)`, [IDS])).rows[0].n); if (!n) continue;
        const triggers = (await db.query(`SELECT tgname FROM pg_trigger WHERE tgrelid=$1::regclass AND NOT tgisinternal AND tgenabled<>'D'`, [t])).rows.map(x => x.tgname);
        for (const g of triggers) await db.query(`ALTER TABLE ${t} DISABLE TRIGGER "${g}"`);
        const deleted = await db.query(`DELETE FROM "${r.s}"."${r.t}" WHERE "${r.col}"::text=ANY($1)`, [IDS]);
        for (const g of triggers) await db.query(`ALTER TABLE ${t} ENABLE TRIGGER "${g}"`);
        console.log("  erased", t, deleted.rowCount);
      }
      console.log("  erased web_auth.companies", (await db.query("DELETE FROM web_auth.companies WHERE id::text=ANY($1)", [IDS])).rowCount);
      const left = await count(); console.log("rows left:", left);
      if (left !== 0) throw new Error("rows remain; nothing committed");
    }
    // Marks each deletion as done, so it is never processed twice.
    for (const d of due) await db.query("INSERT INTO web_auth.audit_logs(actor_user_id,action,metadata) VALUES($1,'auth.account.purged',$2)", [d.actor_user_id, { deletion: d.id, companies: d.metadata.companies }]);
    await closeAll();
    if (commit) { await db.query("COMMIT"); console.log("COMMITTED: data of deleted accounts erased."); }
    else { await db.query("ROLLBACK"); console.log("DRY RUN OK: rolled back, nothing changed. Add 'commit' to erase."); }
  } catch (error) { await db.query("ROLLBACK"); console.log("ROLLED BACK:", error.message); process.exitCode = 1; }
  await db.end();
})().catch(error => { console.error(error.message); process.exit(1); });
