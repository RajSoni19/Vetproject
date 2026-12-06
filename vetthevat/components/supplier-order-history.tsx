"use client";
// Every order sent to a supplier (on WhatsApp), from the database.
// Used on the Orders page and under Price Comparison, so both always agree.
import {ukDate} from "@/lib/uk-date";
import { Fragment, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Ban, ChevronDown, Clock3, MessageCircle, PackageCheck, ShoppingCart, Truck } from "lucide-react";
import { whatsappNumber, whatsappOrderMessage, type SupplierOrder } from "@/lib/supplier-orders";

const money = (value: number, currency = "GBP") => new Intl.NumberFormat("en-GB", { style: "currency", currency }).format(value);

export function SupplierOrderHistory({ companyId, companyName, reloadToken = 0, title = "Order history" }: { companyId: string; companyName?: string; reloadToken?: number; title?: string }) {
  const [orders, setOrders] = useState<SupplierOrder[] | null>(null);
  const [companyPhone, setCompanyPhone] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [open, setOpen] = useState("");
  const [filter, setFilter] = useState<"all" | SupplierOrder["status"]>("all");

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/business/supplier-orders", { headers: { "x-company-id": companyId }, cache: "no-store" });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.error?.message ?? "Orders could not be loaded.");
      setOrders(body.data.items); setError("");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Orders could not be loaded."); }
  }, [companyId]);
  useEffect(() => { void load(); }, [load, reloadToken]);
  // The business WhatsApp number is needed to send an order again.
  useEffect(() => {
    let active = true;
    fetch("/api/business/company-contact", { headers: { "x-company-id": companyId }, cache: "no-store" }).then(r => r.ok ? r.json() : null).then(b => { if (active) setCompanyPhone(b?.data?.phone ?? null); }).catch(() => undefined);
    return () => { active = false; };
  }, [companyId]);

  async function setStatus(order: SupplierOrder, status: SupplierOrder["status"]) {
    try {
      const session = await fetch("/api/auth/session", { cache: "no-store" });
      if (!session.ok) throw new Error("Please sign in again.");
      const csrf = (await session.json()).csrfToken;
      const response = await fetch(`/api/business/supplier-orders/${order.id}`, { method: "PATCH", headers: { "x-company-id": companyId, "x-csrf-token": csrf, "idempotency-key": crypto.randomUUID(), "content-type": "application/json" }, body: JSON.stringify({ status }) });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.error?.message ?? "The order could not be updated.");
      setOrders(current => (current ?? []).map(o => o.id === body.data.id ? body.data : o));
      setNotice(`${order.number} marked as ${status}.`);
    } catch (reason) { setNotice(reason instanceof Error ? reason.message : "The order could not be updated."); }
  }
  function resend(order: SupplierOrder) {
    window.open(`https://wa.me/${whatsappNumber(companyPhone)}?text=${encodeURIComponent(whatsappOrderMessage(order, companyName, order.number))}`, "_blank", "noopener,noreferrer");
  }

  const all = orders ?? [];
  const shown = all.filter(o => filter === "all" || o.status === filter);
  const count = (status: SupplierOrder["status"]) => all.filter(o => o.status === status).length;
  const waiting = count("sent");
  const waitingValue = all.filter(o => o.status === "sent").reduce((sum, o) => sum + o.total, 0);
  const statusPill = (o: SupplierOrder) => <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${o.status === "delivered" ? "bg-emerald-100 text-emerald-800" : o.status === "cancelled" ? "bg-slate-100 text-slate-600" : "bg-amber-100 text-amber-800"}`}>
    {o.status === "delivered" ? <PackageCheck className="h-3.5 w-3.5" /> : o.status === "cancelled" ? <Ban className="h-3.5 w-3.5" /> : <Clock3 className="h-3.5 w-3.5" />}{o.status === "sent" ? "Waiting for delivery" : o.status === "delivered" ? "Delivered" : "Cancelled"}</span>;
  const actions = (o: SupplierOrder) => o.status === "sent" ? <div className="flex flex-wrap items-center justify-end gap-2">
      <Button type="button" className="min-h-9 rounded-lg bg-emerald-700 px-3 text-xs hover:bg-emerald-800" onClick={() => void setStatus(o, "delivered")}><PackageCheck className="h-4 w-4" />Mark delivered</Button>
      <Button type="button" variant="outline" className="min-h-9 rounded-lg px-3 text-xs" onClick={() => resend(o)}><MessageCircle className="h-4 w-4" />Send again</Button>
      <button type="button" className="min-h-9 px-1 text-xs font-semibold text-red-700 underline" onClick={() => { if (window.confirm(`Cancel order ${o.number}?`)) void setStatus(o, "cancelled"); }}>Cancel</button></div>
    : <button type="button" className="min-h-9 text-xs font-semibold text-muted underline" onClick={() => void setStatus(o, "sent")}>Undo</button>;
  const items = (o: SupplierOrder) => <ul className="grid gap-1 text-sm">{o.lines.map((line, i) => <li key={i} className="flex justify-between gap-3"><span><strong className="tabular-nums">{line.quantity} ×</strong> <span translate="no" data-vtv-name="">{line.name}</span></span><span className="shrink-0 tabular-nums text-muted">{money(line.unitPrice, o.currency)} each · <strong className="text-slate-800">{money(line.unitPrice * line.quantity, o.currency)}</strong></span></li>)}</ul>;
  return <Card id="order-history" className="min-w-0 rounded-2xl p-4 sm:p-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="flex items-center gap-2 text-xl font-bold"><Truck className="h-5 w-5 text-brand-700" />{title}</h2>
        {all.length ? <p className="mt-0.5 text-sm text-muted">{waiting ? <><strong className="text-amber-800">{waiting} waiting for delivery</strong> ({money(waitingValue, all[0]?.currency ?? "GBP")}) · </> : null}{all.length} order{all.length === 1 ? "" : "s"} in total</p> : null}</div>
    </div>
    {all.length ? <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Show orders">
      {([["all", "All", all.length], ["sent", "Waiting", waiting], ["delivered", "Delivered", count("delivered")], ["cancelled", "Cancelled", count("cancelled")]] as const).map(([key, label, n]) =>
        <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)} className={`inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-semibold ${filter === key ? "bg-brand-700 text-white shadow" : "bg-wash text-slate-700 ring-1 ring-line hover:bg-brand-50"}`}>{label}<span className={`rounded-full px-1.5 text-xs tabular-nums ${filter === key ? "bg-white/25" : "bg-white text-muted"}`}>{n}</span></button>)}
    </div> : null}
    {notice ? <p role="status" className="mt-3 rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">{notice}</p> : null}
    {error ? <p role="alert" className="mt-3 text-sm text-red-800">{error} <button type="button" className="underline" onClick={() => void load()}>Try again</button></p>
      : orders === null ? <div className="mt-4 grid gap-2" aria-busy="true">{[0, 1, 2].map(i => <div key={i} className="h-14 animate-pulse rounded-xl bg-wash" />)}<span className="sr-only" role="status">Loading orders…</span></div>
      : !orders.length ? <div className="mt-4 grid justify-items-center rounded-2xl bg-wash p-8 text-center"><span className="grid h-14 w-14 place-items-center rounded-2xl bg-brand-50 text-brand-700"><ShoppingCart className="h-7 w-7" /></span>
          <p className="mt-3 font-semibold">No orders yet</p><p className="mt-1 max-w-md text-sm text-muted">Add products from your suppliers and send the order on WhatsApp. It is saved here, so you can see what you ordered and mark it delivered.</p>
          <Link href="/app/ors/dashboard#products" className="workflow-primary mt-4">Start an order</Link></div>
      : !shown.length ? <p className="mt-4 rounded-xl bg-wash p-4 text-center text-sm text-muted">No orders in this view.</p>
      : <>
        <ul className="mt-4 grid gap-3 md:hidden">{shown.map(o => <li key={o.id} className="rounded-2xl border border-line p-3">
          <div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="break-words font-bold leading-tight"><span translate="no" data-vtv-name="">{o.supplierName}</span></p><p className="text-xs text-muted">{o.number} · {ukDate(o.createdAt)} · {o.lines.length} item{o.lines.length === 1 ? "" : "s"}</p></div>
            <p className="shrink-0 text-lg font-bold tabular-nums">{money(o.total, o.currency)}</p></div>
          <div className="mt-2 flex items-center justify-between gap-2">{statusPill(o)}<button type="button" className="text-xs font-semibold text-brand-700 underline" onClick={() => setOpen(open === o.id ? "" : o.id)} aria-expanded={open === o.id}>{open === o.id ? "Hide items" : "Show items"}</button></div>
          {open === o.id ? <div className="mt-2 rounded-xl bg-wash p-3">{items(o)}</div> : null}
          <div className="mt-3">{actions(o)}</div></li>)}</ul>
        <div className="mt-4 hidden overflow-x-auto md:block"><table className="w-full min-w-[760px] text-sm"><thead className="text-left text-xs text-muted"><tr><th className="py-2">Order</th><th>Date</th><th>Supplier</th><th>Items</th><th>Total</th><th>Status</th><th className="text-right">Actions</th></tr></thead>
        <tbody>{shown.map(o => <Fragment key={o.id}><tr className="border-t border-line align-middle hover:bg-brand-50/40">
          <td className="py-3 font-semibold"><button type="button" className="inline-flex items-center gap-1 underline decoration-dotted" onClick={() => setOpen(open === o.id ? "" : o.id)} aria-expanded={open === o.id} title="Show the items">{o.number}<ChevronDown className={`h-4 w-4 transition ${open === o.id ? "rotate-180" : ""}`} /></button><span className="block text-[11px] font-normal text-muted">{o.channel === "whatsapp" ? "WhatsApp" : "Email (old)"}</span></td>
          <td className="whitespace-nowrap text-muted">{ukDate(o.createdAt)}</td>
          <td className="font-semibold"><span translate="no" data-vtv-name="">{o.supplierName}</span></td><td>{o.lines.length}</td><td className="font-bold tabular-nums">{money(o.total, o.currency)}</td>
          <td>{statusPill(o)}</td>
          <td className="py-2 text-right">{actions(o)}</td></tr>
          {open === o.id ? <tr className="bg-wash"><td colSpan={7} className="p-3">{items(o)}</td></tr> : null}
        </Fragment>)}</tbody></table></div></>}
  </Card>;
}
