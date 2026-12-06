"use client";
// ORS price comparison from the company's own purchase invoices (last N weeks):
// cheapest supplier per product, price-change alerts, and an order list that is
// grouped by supplier and sent on WhatsApp.
import {ukDate} from "@/lib/uk-date";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Camera, CheckCircle2, ChevronRight, Download, LayoutGrid, List, Minus, MessageCircle, Package, Plus, PoundSterling, ReceiptText, RefreshCw, Scale, Search, Send, ShoppingCart, Sparkles, Store, Trash2, TrendingDown, TrendingUp, Truck, Users, X } from "lucide-react";
import { productIcon, productTone } from "@/lib/product-icons";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { matchesProductSearch, type PriceComparison, type ProductComparison } from "@/lib/price-comparison";
import { normalizePhone, whatsappNumber, whatsappOrderMessage, type SupplierOrder } from "@/lib/supplier-orders";
import { SupplierOrderHistory } from "@/components/supplier-order-history";

type OrderLine = { key: string; name: string; supplierId: string; supplierName: string; unitPrice: number; quantity: number; currency: string };
type Group = { supplierId: string; supplierName: string; lines: OrderLine[]; total: number };
const money = (value: number, currency = "GBP") => new Intl.NumberFormat("en-GB", { style: "currency", currency }).format(value);
const storageKey = (companyId: string) => `vtv-order-list:${companyId}`;
// Pack size printed in the product name: "5kg", "24x330ml", "10L", "18 PACK".
function packSize(name: string) {
  return name.match(/\b\d+\s*x\s*\d+(?:\.\d+)?\s*(?:ml|cl|l|g|kg)\b|\b\d+(?:\.\d+)?\s*(?:kg|g|ml|cl|l|ltr|litre|gal)\b|\b\d+\s*(?:pack|pk|pcs|bunch(?:es)?|box(?:es)?|cans?|bottles?)\b/i)?.[0].replace(/\s+/g, " ") ?? "—";
}
function unitOf(name: string) {
  const p = packSize(name).toLowerCase();
  return /kg|g\b/.test(p) ? "kg" : /\bl\b|ltr|litre|ml|cl/.test(p) ? "litre" : /pack|pk|x/.test(p) ? "pack" : /box/.test(p) ? "box" : /bunch/.test(p) ? "bunch" : "each";
}

// "Cheapest" only when one supplier really is cheaper: not for a single price, nor for equal prices.
const cheaperExists = (product: ProductComparison) => product.suppliers.length > 1 && product.bestPrice < product.highestPrice;

// home: shown as the ORS dashboard, with big shortcuts to the other ORS pages above the comparison.
export function SupplierPriceComparison({ companyId, companyName, home = false }: { companyId: string; companyName?: string; home?: boolean }) {
  const [data, setData] = useState<PriceComparison | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  // Ordering needs every product bought recently, not only the last few weeks: an invoice dated a
  // few months back (scanned today) must still offer its items. Default one year; the choice is
  // remembered on this device.
  const [weeks, setWeeksState] = useState(52);
  useEffect(() => { try { const saved = Number(window.localStorage.getItem("vtv.price-weeks.v1")); if ([4, 6, 10, 12, 26, 52, 104, 5200].includes(saved)) setWeeksState(saved); } catch { /* storage blocked */ } }, []);
  const setWeeks = (value: number) => { setWeeksState(value); try { window.localStorage.setItem("vtv.price-weeks.v1", String(value)); } catch { /* storage blocked */ } };
  const [query, setQuery] = useState("");
  // Filter chips (all / sold by 2+ suppliers / price changed / in my order), sorting, and cards or
  // table layout (remembered on this device). Long lists show 24 products at a time.
  const [filter, setFilter] = useState<"all" | "compared" | "changed" | "order">("all"), [showCount, setShowCount] = useState(24);
  const [sort, setSort] = useState<"usual" | "saving" | "price" | "name">("usual");
  const [view, setViewState] = useState<"cards" | "table">("cards");
  useEffect(() => { try { if (window.localStorage.getItem("vtv.ors-view.v1") === "table") setViewState("table"); } catch { /* storage blocked */ } }, []);
  const setView = (value: "cards" | "table") => { setViewState(value); try { window.localStorage.setItem("vtv.ors-view.v1", value); } catch { /* storage blocked */ } };
  const [alertsAll, setAlertsAll] = useState(false);
  const [order, setOrder] = useState<OrderLine[]>([]);
  const [notice, setNotice] = useState("");
  const [cartOpen, setCartOpen] = useState(false);
  const [companyPhone, setCompanyPhone] = useState<string | null>(null);
  const [editingPhone, setEditingPhone] = useState(false);
  // Close the cart panel once it is empty (after sending, or clearing).
  useEffect(() => { if (!order.length) setCartOpen(false); }, [order.length]);
  // Short messages disappear by themselves.
  useEffect(() => { if (!notice) return; const timer = setTimeout(() => setNotice(""), 6000); return () => clearTimeout(timer); }, [notice]);
  useEffect(() => {
    let active = true;
    fetch("/api/business/company-contact", { headers: { "x-company-id": companyId }, cache: "no-store" }).then(r => r.ok ? r.json() : null).then(b => { if (active) setCompanyPhone(b?.data?.phone ?? null); }).catch(() => undefined);
    return () => { active = false; };
  }, [companyId]);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const response = await fetch(`/api/business/price-comparison?weeks=${weeks}&threshold=10`, { headers: { "x-company-id": companyId }, cache: "no-store", signal: AbortSignal.timeout(30000) });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.error?.message ?? "Price comparison could not be loaded.");
      setData(body.data);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Price comparison could not be loaded."); }
    finally { setLoading(false); }
  }, [companyId, weeks]);
  useEffect(() => { void load(); }, [load]);
  // The order list is a working draft on this device until it is sent; sent
  // orders are saved in the database as order history.
  useEffect(() => { try { setOrder(JSON.parse(localStorage.getItem(storageKey(companyId)) ?? "[]")); } catch { setOrder([]); } }, [companyId]);
  const saveOrder = (next: OrderLine[] | ((current: OrderLine[]) => OrderLine[])) => setOrder(current => {
    const value = typeof next === "function" ? next(current) : next;
    try { localStorage.setItem(storageKey(companyId), JSON.stringify(value)); } catch { /* storage unavailable */ }
    return value;
  });
  const [historyToken, setHistoryToken] = useState(0);
  async function mutate<T = SupplierOrder>(url: string, method: "POST" | "PATCH" | "PUT", body: unknown): Promise<T> {
    const session = await fetch("/api/auth/session", { cache: "no-store" });
    if (!session.ok) throw new Error("Please sign in again.");
    const csrf = (await session.json()).csrfToken;
    const response = await fetch(url, { method, headers: { "x-company-id": companyId, "x-csrf-token": csrf, "idempotency-key": crypto.randomUUID(), "content-type": "application/json" }, body: JSON.stringify(body) });
    const result = await response.json().catch(() => null);
    if (!response.ok) throw new Error(result?.error?.message ?? "The order could not be saved.");
    return result.data as T;
  }
  // Save the order, then take its items off the draft list.
  async function recordOrder(group: Group, channel: "whatsapp") {
    const saved = await mutate("/api/business/supplier-orders", "POST", { supplierId: group.supplierId || null, supplierName: group.supplierName, channel, currency: group.lines[0]?.currency ?? "GBP", lines: group.lines.map(line => ({ name: line.name, quantity: line.quantity, unitPrice: line.unitPrice })) });
    const sentKeys = new Set(group.lines.map(line => line.key));
    saveOrder(current => current.filter(line => !(sentKeys.has(line.key) && line.supplierId === group.supplierId)));
    setHistoryToken(n => n + 1);
    return saved;
  }

  const changedKeys = useMemo(() => new Set((data?.alerts ?? []).map(alert => alert.key)), [data]);
  const products = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = (data?.products ?? []).filter(p => (filter !== "compared" || p.suppliers.length > 1) && (filter !== "changed" || changedKeys.has(p.key)) && (filter !== "order" || order.some(line => line.key === p.key))
      && (!q || matchesProductSearch([p.name, ...(p.aliases ?? [])], q) || p.suppliers.some(s => s.supplierName.toLowerCase().includes(q))));
    if (sort === "saving") list.sort((a, b) => b.potentialSaving - a.potentialSaving || b.savingPercent - a.savingPercent);
    else if (sort === "price") list.sort((a, b) => a.bestPrice - b.bestPrice);
    else if (sort === "name") list.sort((a, b) => a.name.localeCompare(b.name));
    return list;
  }, [data, query, filter, sort, order, changedKeys]);
  const shown = query.trim() ? products : products.slice(0, showCount);
  // Columns: the suppliers of the products on screen (most products first), so a product bought
  // only from a smaller supplier still shows its price; at most 6 columns fit the table.
  const supplierColumns = useMemo(() => {
    const count = new Map<string, number>();
    for (const product of products) for (const price of product.suppliers) count.set(price.supplierId, (count.get(price.supplierId) ?? 0) + 1);
    return (data?.suppliers ?? []).filter(s => count.has(s.id)).sort((a, b) => count.get(b.id)! - count.get(a.id)! || a.name.localeCompare(b.name)).slice(0, 6);
  }, [data, products]);
  const groups = useMemo<Group[]>(() => {
    const map = new Map<string, Group>();
    for (const line of order) {
      const group = map.get(line.supplierId) ?? { supplierId: line.supplierId, supplierName: line.supplierName, lines: [], total: 0 };
      group.lines.push(line); group.total += line.unitPrice * line.quantity; map.set(line.supplierId, group);
    }
    return [...map.values()].sort((a, b) => b.total - a.total);
  }, [order]);
  const orderTotal = order.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);
  const orderAtHighest = order.reduce((sum, line) => { const product = data?.products.find(p => p.key === line.key); return sum + (product?.highestPrice ?? line.unitPrice) * line.quantity; }, 0);
  // Recommendation only from products bought from 2+ suppliers.
  const compared = (data?.products ?? []).filter(cheaperExists);
  const recommendation = (() => {
    const counts = new Map<string, { name: string; wins: number; saving: number }>();
    for (const p of compared) { const best = p.suppliers.find(s => s.cheapest)!; const entry = counts.get(best.supplierId) ?? { name: best.supplierName, wins: 0, saving: 0 }; entry.wins++; entry.saving += p.potentialSaving; counts.set(best.supplierId, entry); }
    return [...counts.values()].sort((a, b) => b.wins - a.wins || b.saving - a.saving)[0];
  })();

  // A first click adds exactly 1 (not the quantity bought last time); the + button adds more.
  function add(product: ProductComparison, supplierId = product.bestSupplierId) {
    const price = product.suppliers.find(s => s.supplierId === supplierId)!;
    const existing = order.find(line => line.key === product.key);
    if (existing && existing.supplierId === supplierId) saveOrder(order.map(line => line === existing ? { ...line, quantity: line.quantity + 1 } : line));
    else saveOrder([...order.filter(line => line.key !== product.key), { key: product.key, name: product.name, supplierId, supplierName: price.supplierName, unitPrice: price.latestPrice, quantity: existing?.quantity ?? 1, currency: product.currency }]);
  }
  // + / - on a product or cart line; going below 1 removes it.
  const bump = (key: string, delta: number) => saveOrder(current => current.flatMap(line => line.key !== key ? [line] : line.quantity + delta <= 0 ? [] : [{ ...line, quantity: Math.min(9999, line.quantity + delta) }]));
  async function saveCompanyPhone(raw: string) {
    const phone = normalizePhone(raw);
    if (!phone) return "Enter a valid mobile number, for example 07306 361031.";
    try { await mutate("/api/business/company-contact", "PUT", { phone }); setCompanyPhone(phone); setEditingPhone(false); return ""; }
    catch (reason) { return reason instanceof Error ? reason.message : "The number could not be saved."; }
  }
  // Every WhatsApp order goes to the one business number saved for this company.
  const whatsappUrl = (text: string) => `https://wa.me/${whatsappNumber(companyPhone)}?text=${encodeURIComponent(text)}`;
  // The WhatsApp tab is opened straight away (browsers block pop-ups opened
  // later), then pointed at the message once the order number is saved.
  async function sendWhatsapp(group: Group, tab = window.open("", "_blank")) {
    try {
      const saved = await recordOrder(group, "whatsapp");
      const url = whatsappUrl(whatsappOrderMessage({ ...group, currency: saved.currency }, companyName, saved.number));
      if (tab) tab.location.href = url; else window.open(url, "_blank", "noopener,noreferrer");
      setNotice(`Order ${saved.number} for ${group.supplierName} saved and opened in WhatsApp — press Send there.`);
      return true;
    } catch (reason) { tab?.close(); setNotice(reason instanceof Error ? reason.message : "The order could not be saved."); return false; }
  }
  // One send at a time, so a double click never saves the same order twice.
  const [busy, setBusy] = useState(false);
  const once = (task: () => Promise<unknown>) => { if (busy) return; setBusy(true); void task().finally(() => setBusy(false)); };
  async function sendAll() {
    if (!groups.length) return;
    const tabs = groups.map(() => window.open("", "_blank"));
    const results = await Promise.all(groups.map((group, index) => sendWhatsapp(group, tabs[index])));
    const ok = results.filter(Boolean).length, failed = results.length - ok;
    setNotice(failed ? `${ok} of ${results.length} orders saved and opened in WhatsApp. ${failed} could not be saved — they are still in your order list, try again.` : `${ok} order${ok === 1 ? "" : "s"} saved and opened in WhatsApp — press Send in each.`);
  }
  function downloadPOs() {
    // Purchase orders go to suppliers, so they list only items and quantities (no prices).
    const rows = ["Supplier,Product,Quantity", ...groups.flatMap(g => g.lines.map(line => `"${g.supplierName.replace(/"/g, '""')}","${line.name.replace(/"/g, '""')}",${line.quantity}`))];
    const url = URL.createObjectURL(new Blob([rows.join("\n")], { type: "text/csv" })), a = document.createElement("a");
    a.href = url; a.download = `purchase-orders-${new Date().toISOString().slice(0, 10)}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  if (loading && !data) return <LoadingSkeleton home={home} />;
  if (error) return <Card className="p-6"><p role="alert" className="text-sm text-red-800">{error}</p><Button className="mt-3" variant="outline" onClick={() => void load()}><RefreshCw className="h-4 w-4" />Try again</Button></Card>;
  if (!data) return null;
  const currency = data.totals.currency;
  const periodText = data.window.weeks >= 5200 ? "all history" : `last ${data.window.weeks} weeks`;
  const itemCount = order.reduce((n, l) => n + l.quantity, 0);
  const counts = { all: data.products.length, compared: data.products.filter(p => p.suppliers.length > 1).length, changed: data.products.filter(p => changedKeys.has(p.key)).length, order: order.length };
  const stats = [[Package, String(data.totals.products), "Products", "On your invoices", "bg-sky-100 text-sky-700"],
    [Store, String(data.totals.suppliers), "Suppliers", "You buy from", "bg-violet-100 text-violet-700"],
    [PoundSterling, money(data.totals.potentialSaving, currency), "You could save", "Buying at the cheapest price", "bg-emerald-100 text-emerald-700"],
    [TrendingUp, String(data.totals.alerts), "Price changes", `${data.window.thresholdPercent}%+ · ${periodText}`, "bg-amber-100 text-amber-700"]] as const;
  const periodOptions = <><option value={4}>Last 4 weeks</option><option value={6}>Last 6 weeks</option><option value={10}>Last 10 weeks</option><option value={12}>Last 12 weeks</option><option value={26}>Last 26 weeks</option><option value={52}>Last year</option><option value={104}>Last 2 years</option><option value={5200}>All history</option></>;
  const clearFilters = () => { setQuery(""); setFilter("all"); setShowCount(24); };
  const savingOf = (atHighest: number, total: number) => atHighest > total ? `${money(atHighest - total, currency)} (${Math.round((atHighest - total) / atHighest * 100)}%)` : "";

  // Phone for WhatsApp orders: asked once, then shown with a Change link.
  const phoneBox = !companyPhone || editingPhone ? <PhoneAsk label="Your WhatsApp number for orders" help="Every order opens in WhatsApp on this number, ready to send." onSave={saveCompanyPhone} />
    : <p className="flex flex-wrap items-center gap-2 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900"><MessageCircle className="h-4 w-4 shrink-0" />Orders open in WhatsApp on <strong>{companyPhone}</strong><button type="button" className="ml-auto text-xs font-semibold underline" onClick={() => setEditingPhone(true)}>Change</button></p>;
  // The order, one box per supplier (each supplier gets its own WhatsApp message).
  const orderGroups = groups.map(group => <section key={group.supplierId} className="min-w-0 rounded-2xl border border-line bg-white">
    <header className="flex items-center gap-3 border-b border-line p-3">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-700 font-bold text-white" aria-hidden="true">{group.supplierName.trim().charAt(0).toUpperCase()}</span>
      <div className="min-w-0 flex-1"><p className="break-words font-bold leading-tight"><span translate="no" data-vtv-name="">{group.supplierName}</span></p><p className="text-xs text-muted">{group.lines.reduce((n, l) => n + l.quantity, 0)} item{group.lines.reduce((n, l) => n + l.quantity, 0) === 1 ? "" : "s"}</p></div>
      <p className="shrink-0 text-lg font-bold tabular-nums">{money(group.total, currency)}</p></header>
    <ul className="divide-y divide-line px-3">{group.lines.map(line => <li key={line.key} className="flex items-center gap-3 py-2.5">
      <ProductPicture name={line.name} aliases={[]} size="sm" />
      <div className="min-w-0 flex-1"><p className="break-words text-sm font-semibold leading-tight"><span translate="no" data-vtv-name="">{line.name}</span></p><p className="text-xs text-muted">{money(line.unitPrice, line.currency)} each</p></div>
      <Stepper value={line.quantity} name={line.name} onMinus={() => bump(line.key, -1)} onPlus={() => bump(line.key, 1)} />
      <p className="hidden w-20 shrink-0 text-right text-sm font-bold tabular-nums sm:block">{money(line.unitPrice * line.quantity, line.currency)}</p></li>)}</ul>
    <div className="p-3 pt-1"><Button type="button" disabled={busy} className="min-h-10 w-full bg-emerald-700 text-sm hover:bg-emerald-800" onClick={() => { const tab = window.open("", "_blank"); once(() => sendWhatsapp(group, tab)); }} title={companyPhone ? `WhatsApp ${companyPhone}` : "Add your WhatsApp number first"}><MessageCircle className="h-4 w-4" />Send this order on WhatsApp</Button></div>
  </section>);
  const orderTotals = <div className="grid gap-3">
    <div className="flex items-end justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wide text-muted">Order total</p><p className="text-3xl font-bold tabular-nums">{money(orderTotal, currency)}</p></div>
      {savingOf(orderAtHighest, orderTotal) ? <p className="rounded-xl bg-emerald-50 px-3 py-2 text-right text-sm font-bold text-emerald-800">You save {savingOf(orderAtHighest, orderTotal)}<span className="block text-xs font-normal">vs the highest prices</span></p> : null}</div>
    <Button type="button" disabled={busy || !groups.length} className="min-h-12 bg-emerald-700 text-base hover:bg-emerald-800" onClick={() => once(sendAll)}><Send className="h-5 w-5" />{busy ? "Saving…" : groups.length > 1 ? `Send all ${groups.length} orders on WhatsApp` : "Send order on WhatsApp"}</Button>
    <Button type="button" variant="outline" className="min-h-10 text-xs" onClick={downloadPOs}><Download className="h-4 w-4 shrink-0" />Download purchase orders (CSV)</Button>
  </div>;

  return <div className="grid min-w-0 grid-cols-1 gap-6">
    {home ? <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-700 via-brand-700 to-brand-900 p-5 text-white shadow-lg sm:p-8">
      <span aria-hidden="true" className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full bg-white/10" />
      <span aria-hidden="true" className="pointer-events-none absolute -bottom-28 right-40 h-56 w-56 rounded-full bg-white/5" />
      <div className="relative flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl">
          <p className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold"><Sparkles className="h-3.5 w-3.5" />Smart ordering</p>
          <h2 className="mt-3 text-2xl font-bold tracking-tight sm:text-4xl">Buy smarter. Save more.</h2>
          <p className="mt-2 text-sm text-white/90 sm:text-base">See what every supplier charges, add what you need, and send the order on WhatsApp. Prices come from your own supplier invoices.</p>
          <div className="mt-5 flex flex-wrap gap-3">
            <a href="#products" className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-white px-5 font-bold text-brand-800 shadow hover:bg-brand-50"><ShoppingCart className="h-5 w-5" />Start an order</a>
            <Link href="/app/ors/supplier-invoices/upload" className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-white/15 px-5 font-semibold text-white ring-1 ring-white/50 hover:bg-white/25"><Camera className="h-5 w-5" />Scan supplier invoice</Link>
          </div>
        </div>
        <label className="grid gap-1 text-xs font-semibold text-white/85">Prices from
          <select aria-label="Period" value={weeks} onChange={e => setWeeks(Number(e.target.value))} className="h-11 rounded-xl border-0 bg-white/15 px-3 text-sm font-semibold text-white ring-1 ring-white/50 [&>option]:text-slate-900">{periodOptions}</select></label>
      </div>
      <dl className="relative mt-7 grid grid-cols-2 gap-3 lg:grid-cols-4">{stats.map(([Icon, value, label, hint]) =>
        <div key={label} className="rounded-2xl bg-white/15 p-4 ring-1 ring-white/20"><dt className="flex items-center gap-1.5 text-xs font-semibold text-white/85"><Icon className="h-4 w-4" />{label}</dt>
          <dd className="mt-1 text-2xl font-bold tabular-nums sm:text-3xl">{value}</dd><dd className="text-xs text-white/80">{hint}</dd></div>)}</dl>
    </section> : <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="text-sm text-muted">Prices from your own supplier invoices · {periodText}</p>
        <select aria-label="Period" value={weeks} onChange={e => setWeeks(Number(e.target.value))} className="field-control h-11 w-auto rounded-xl">{periodOptions}</select>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{stats.map(([Icon, value, label, hint, tone]) =>
        <Card key={label} className="flex items-center gap-3 rounded-2xl p-4"><span className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl ${tone}`}><Icon className="h-6 w-6" /></span>
          <div className="min-w-0"><p className="text-2xl font-bold tabular-nums">{value}</p><p className="text-sm font-semibold">{label}</p><p className="truncate text-xs text-muted">{hint}</p></div></Card>)}</div>
    </>}

    {home ? <nav aria-label="ORS shortcuts" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {([["/app/ors/orders", Truck, "My orders", "Track and mark delivered", "bg-sky-100 text-sky-700"], ["/app/ors/supplier-invoices", ReceiptText, "Supplier invoices", "Everything you scanned", "bg-violet-100 text-violet-700"],
        ["/app/ors/suppliers", Users, "Suppliers", "Contacts and numbers", "bg-emerald-100 text-emerald-700"], ["/app/ors/prices", Scale, "Price comparison", "Full price table", "bg-amber-100 text-amber-700"]] as const).map(([href, Icon, title, text, tone]) =>
        <Link key={href} href={href} className="group flex items-center gap-3 rounded-2xl border border-line bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-brand-500 hover:shadow-md">
          <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${tone}`}><Icon className="h-5 w-5" /></span>
          <span className="min-w-0 flex-1"><span className="block font-semibold leading-tight">{title}</span><span className="block text-xs text-muted">{text}</span></span><ChevronRight className="hidden h-4 w-4 shrink-0 text-muted group-hover:text-brand-700 sm:block" /></Link>)}
    </nav> : null}

    {!data.products.length ? <Card className="grid justify-items-center rounded-2xl p-10 text-center">
      <span className="grid h-16 w-16 place-items-center rounded-2xl bg-brand-50 text-brand-700"><Camera className="h-8 w-8" /></span>
      <h2 className="mt-4 text-xl font-bold">Scan your first supplier invoice</h2>
      <p className="mt-2 max-w-md text-sm text-muted">Every line on a supplier invoice becomes a product price here. Scan invoices from two or more suppliers and ORS shows you who is cheapest.</p>
      <Link href="/app/ors/supplier-invoices/upload" className="workflow-primary mt-5"><Camera className="mr-2 h-5 w-5" />Scan a supplier invoice</Link></Card> : null}

    {data.products.length ? <div className="grid min-w-0 gap-5 lg:grid-cols-5">
      <Card className="relative overflow-hidden rounded-2xl border-emerald-200 bg-gradient-to-br from-emerald-50 to-white p-5 lg:col-span-2">
        <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-emerald-800"><Sparkles className="h-4 w-4" />ORS recommendation</p>
        {recommendation ? <><p className="mt-2 text-xl font-bold leading-snug">Buy most from <span translate="no" data-vtv-name="">{recommendation.name}</span></p>
          <p className="mt-1 text-sm text-slate-700">Cheapest for <strong>{recommendation.wins} of {compared.length}</strong> products you buy from more than one supplier.</p>
          {recommendation.saving > 0 ? <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-emerald-700 px-3 py-1 text-sm font-bold text-white"><PoundSterling className="h-4 w-4" />About {money(recommendation.saving, currency)} saving on your usual quantities</p> : null}</>
          : <p className="mt-2 text-sm text-slate-700">Buy the same product from two or more suppliers and ORS will tell you who is cheapest.</p>}
        <ol className="mt-4 grid grid-cols-2 gap-2 text-xs text-slate-700 sm:grid-cols-4 lg:grid-cols-2">{["Add items", "ORS picks the cheapest", "Grouped by supplier", "Send on WhatsApp"].map((text, index) =>
          <li key={text} className="flex items-center gap-2 rounded-lg bg-white/80 px-2 py-1.5 ring-1 ring-emerald-100"><span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-emerald-700 text-[11px] font-bold text-white">{index + 1}</span>{text}</li>)}</ol>
      </Card>
      <Card className="min-w-0 rounded-2xl p-5 lg:col-span-3">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="flex items-center gap-2 font-bold"><span className="grid h-8 w-8 place-items-center rounded-lg bg-amber-100 text-amber-700"><TrendingUp className="h-4 w-4" /></span>Price changes</h2>
          <span className="text-xs text-muted">{data.window.thresholdPercent}% or more · {periodText}</span></div>
        {data.alerts.length ? <ul className="mt-2 divide-y divide-line">{(alertsAll ? data.alerts : data.alerts.slice(0, 4)).map(alert => <li key={alert.key + alert.supplierId} className="flex items-center gap-3 py-2.5">
          <ProductPicture name={alert.name} aliases={[]} size="sm" />
          <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold"><span translate="no" data-vtv-name="">{alert.name}</span></p><p className="truncate text-xs text-muted"><span translate="no" data-vtv-name="">{alert.supplierName}</span> · {ukDate(alert.on)}</p></div>
          <p className="shrink-0 text-right text-sm tabular-nums"><span className="block text-xs text-muted line-through">{money(alert.previousPrice, alert.currency)}</span><span className="font-bold">{money(alert.currentPrice, alert.currency)}</span></p>
          <span className={`inline-flex w-[4.5rem] shrink-0 items-center justify-center gap-1 rounded-full px-2 py-1 text-xs font-bold ${alert.changePercent > 0 ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-700"}`}>{alert.changePercent > 0 ? <TrendingUp className="h-3.5 w-3.5" aria-label="up" /> : <TrendingDown className="h-3.5 w-3.5" aria-label="down" />}{Math.abs(alert.changePercent)}%</span></li>)}</ul>
          : <p className="mt-3 flex items-center gap-2 rounded-xl bg-wash p-3 text-sm text-muted"><CheckCircle2 className="h-5 w-5 text-emerald-600" />No price changes of {data.window.thresholdPercent}% or more — your prices are steady.</p>}
        {data.alerts.length > 4 ? <button type="button" className="mt-2 text-sm font-semibold text-brand-700 underline" onClick={() => setAlertsAll(v => !v)}>{alertsAll ? "Show fewer" : `Show all ${data.alerts.length} price changes`}</button> : null}
      </Card>
    </div> : null}

    {data.products.length ? <section id="products" className="min-w-0 scroll-mt-24" aria-labelledby="products-title">
      <Card className="min-w-0 rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0"><h2 id="products-title" className="text-xl font-bold">{home ? "Order from your suppliers" : "Supplier price comparison"}</h2>
            <p className="mt-0.5 text-sm text-muted">Tap <strong>Add</strong> to order at the best price, or tap a supplier&apos;s price to order from that supplier.</p></div>
          <div className="flex shrink-0 rounded-xl border border-line bg-wash p-1" role="group" aria-label="Layout">
            {([["cards", LayoutGrid, "Cards"], ["table", List, "Table"]] as const).map(([key, Icon, label]) => <button key={key} type="button" aria-pressed={view === key} onClick={() => setView(key)} className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold ${view === key ? "bg-white text-brand-800 shadow-sm" : "text-slate-600 hover:text-slate-900"}`}><Icon className="h-4 w-4" />{label}</button>)}
          </div>
        </div>
        <div className="mt-4 flex flex-col gap-3 md:flex-row md:items-center">
          <label className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-line bg-white px-3 focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-500/20"><Search className="h-5 w-5 shrink-0 text-muted" />
            <input value={query} onChange={e => { setQuery(e.target.value); setShowCount(24); }} placeholder="Search a product or supplier (e.g. chicken, milk…)" aria-label="Search products" className="h-12 w-full min-w-0 bg-transparent text-base outline-none" />
            {query ? <button type="button" aria-label="Clear search" onClick={() => setQuery("")} className="grid h-8 w-8 shrink-0 place-items-center rounded-full hover:bg-wash"><X className="h-4 w-4" /></button> : null}</label>
          <select aria-label="Sort products" value={sort} onChange={e => setSort(e.target.value as typeof sort)} className="field-control h-12 rounded-xl md:w-56"><option value="usual">Sort: most bought</option><option value="saving">Sort: biggest saving</option><option value="price">Sort: lowest price</option><option value="name">Sort: name A–Z</option></select>
        </div>
        <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Show products">
          {([["all", "All products"], ["compared", "Sold by 2+ suppliers"], ["changed", "Price changed"], ["order", "In my order"]] as const).map(([key, label]) =>
            <button key={key} type="button" aria-pressed={filter === key} onClick={() => { setFilter(key); setShowCount(24); }} title={key === "compared" ? "Products you buy from two or more suppliers, so you can compare their prices" : undefined}
              className={`inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-semibold transition ${filter === key ? "bg-brand-700 text-white shadow" : "bg-wash text-slate-700 ring-1 ring-line hover:bg-brand-50"}`}>{label}
              <span className={`rounded-full px-1.5 text-xs tabular-nums ${filter === key ? "bg-white/25" : "bg-white text-muted"}`}>{counts[key]}</span></button>)}
        </div>

        {!products.length ? <div className="grid justify-items-center py-10 text-center"><Search className="h-8 w-8 text-muted" /><p className="mt-2 font-semibold">No products match{query ? ` “${query}”` : " this filter"}.</p>
          <Button type="button" variant="outline" className="mt-3" onClick={clearFilters}>Show all products</Button></div>
          : view === "cards" ? <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">{shown.map(product =>
            <ProductCard key={product.key} product={product} line={order.find(line => line.key === product.key)} changed={changedKeys.has(product.key)} onAdd={supplierId => add(product, supplierId)} onBump={delta => bump(product.key, delta)} />)}</div>
          : <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="text-xs text-muted"><tr><th className="py-2 pr-3">Product</th><th className="px-2">Pack size</th>{supplierColumns.map(s => <th key={s.id} className="px-2"><span translate="no" data-vtv-name="">{s.name}</span></th>)}<th className="px-2">Best price</th><th /></tr></thead>
            <tbody>{shown.map(product => {
              const inOrder = order.find(line => line.key === product.key);
              return <tr key={product.key} className="border-t border-line align-middle">
                <td className="py-3 pr-3 font-semibold"><div className="flex items-center gap-3"><ProductPicture name={product.name} aliases={product.aliases ?? []} />
                  <div className="min-w-0"><span translate="no" data-vtv-name="">{product.name}</span>{product.aliases?.length ? <span className="block text-xs font-normal text-muted" title="Different spellings on supplier invoices, compared as one product">Also: {product.aliases.join(", ")}</span> : null}</div></div></td>
                <td className="px-2 text-muted">{packSize(product.name)}</td>
                {supplierColumns.map(s => { const price = product.suppliers.find(p => p.supplierId === s.id);
                  return <td key={s.id} className="px-2 py-2">{price ? <button type="button" onClick={() => add(product, s.id)} title={`Order from ${s.name}`} className={`w-full rounded-lg px-2 py-1.5 text-center tabular-nums ${price.cheapest && cheaperExists(product) ? "border-2 border-emerald-400 bg-emerald-50" : "hover:bg-wash"}`}>
                    <span className="inline-flex items-center gap-0.5 font-semibold">{money(price.latestPrice, product.currency)}
                      {price.changePercent !== null && Math.abs(price.changePercent) >= 0.1 ? price.changePercent > 0 ? <ArrowUp className="h-3.5 w-3.5 text-red-600" aria-label="price up" /> : <ArrowDown className="h-3.5 w-3.5 text-emerald-600" aria-label="price down" /> : null}</span>
                    <span className="block text-[11px] text-muted">{ukDate(price.latestOn)}</span>
                    {price.cheapest && cheaperExists(product) ? <span className="mt-0.5 inline-block rounded bg-emerald-600 px-1.5 text-[10px] font-bold text-white">Cheapest</span> : null}</button> : <span className="block text-center text-muted">—</span>}</td>; })}
                <td className="px-2 tabular-nums"><span className="font-bold">{money(product.bestPrice, product.currency)}</span><span className="block max-w-40 truncate text-[11px] text-muted" title={product.suppliers.find(p => p.supplierId === product.bestSupplierId)?.supplierName}>{product.suppliers.find(p => p.supplierId === product.bestSupplierId)?.supplierName}</span>{product.savingPercent > 0 ? <span className="block text-xs font-semibold text-emerald-700">Save {product.savingPercent}%</span> : null}</td>
                <td className="py-2">{inOrder ? <Stepper value={inOrder.quantity} name={product.name} onMinus={() => bump(inOrder.key, -1)} onPlus={() => bump(inOrder.key, 1)} /> : <Button type="button" variant="outline" className="min-h-9 whitespace-nowrap px-3 text-xs font-bold text-emerald-700" onClick={() => add(product)} aria-label={`Add ${product.name} to order`}><Plus className="h-4 w-4" />Add</Button>}</td>
              </tr>; })}</tbody>
          </table></div>}
        {shown.length < products.length ? <div className="mt-4 flex flex-wrap items-center justify-center gap-3 text-sm text-muted"><span>Showing {shown.length} of {products.length} products</span>
          <Button type="button" variant="outline" className="rounded-xl" onClick={() => setShowCount(n => n + 24)}>Show more products</Button></div> : null}
      </Card>
    </section> : null}

    {order.length ? <section id="order" aria-labelledby="order-title" className="grid min-w-0 scroll-mt-24 gap-5 xl:grid-cols-[1fr_380px]">
      <Card className="min-w-0 rounded-2xl p-4 sm:p-5"><div className="flex flex-wrap items-center justify-between gap-2"><h2 id="order-title" className="flex items-center gap-2 text-xl font-bold"><ShoppingCart className="h-5 w-5 text-brand-700" />Your order <span className="rounded-full bg-brand-700 px-2.5 py-0.5 text-xs text-white">{itemCount} item{itemCount === 1 ? "" : "s"}</span></h2>
          <button type="button" className="rounded-lg px-3 py-1.5 text-sm font-semibold text-red-700 hover:bg-red-50" onClick={() => { if (window.confirm("Remove everything from your order?")) saveOrder([]); }}>Clear order</button></div>
        <p className="mt-1 text-sm text-muted">Grouped by supplier. Each supplier gets its own WhatsApp message.</p>
        <div className="mt-4 grid gap-4 lg:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">{orderGroups}</div></Card>
      <Card className="grid h-fit min-w-0 gap-4 rounded-2xl p-5 xl:sticky xl:top-24"><h2 className="text-lg font-bold">Send your order</h2>{phoneBox}{orderTotals}</Card>
    </section> : null}

    <SupplierOrderHistory companyId={companyId} companyName={companyName} reloadToken={historyToken} />

    {notice ? <p role="status" className={`fixed inset-x-3 z-[60] mx-auto max-w-xl rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white shadow-xl lg:left-[260px] ${order.length && !cartOpen ? "bottom-24" : "bottom-4"}`}>{notice}</p> : null}

    {order.length && !cartOpen ? <button type="button" onClick={() => setCartOpen(true)} className="fixed inset-x-3 bottom-3 z-40 mx-auto flex max-w-xl items-center justify-between gap-3 rounded-2xl bg-brand-800 px-4 py-3 text-left text-white shadow-2xl ring-4 ring-white hover:bg-brand-900 lg:left-[260px]" aria-label="View your order">
      <span className="flex items-center gap-3"><span className="relative"><ShoppingCart className="h-7 w-7" /><span className="absolute -right-2 -top-2 grid h-5 min-w-5 place-items-center rounded-full bg-white px-1 text-[11px] font-bold text-brand-800">{itemCount}</span></span><span><span className="block text-xs font-semibold opacity-90">{itemCount} item{itemCount === 1 ? "" : "s"} · {groups.length} supplier{groups.length === 1 ? "" : "s"}</span><span className="block text-lg font-bold tabular-nums">{money(orderTotal, currency)}</span></span></span>
      <span className="flex items-center gap-1 rounded-xl bg-white/15 px-3 py-2 font-bold">View order<ChevronRight className="h-5 w-5" /></span></button> : null}

    {cartOpen ? <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Your order" onKeyDown={e => { if (e.key === "Escape") setCartOpen(false); }}>
      <button type="button" aria-label="Close order" className="absolute inset-0 bg-black/40" onClick={() => setCartOpen(false)} />
      <aside className="absolute right-0 top-0 flex h-full w-full max-w-md flex-col bg-wash shadow-2xl">
        <div className="flex items-center justify-between border-b border-line bg-white p-4"><h2 className="flex items-center gap-2 text-xl font-bold"><ShoppingCart className="h-5 w-5 text-brand-700" />Your order <span className="rounded-full bg-brand-700 px-2.5 py-0.5 text-xs text-white">{itemCount}</span></h2>
          <div className="flex items-center gap-1">{order.length ? <button type="button" className="rounded-md px-2 py-1 text-xs font-semibold text-red-700 hover:bg-red-50" onClick={() => { if (window.confirm("Remove everything from your order?")) saveOrder([]); }}>Clear</button> : null}
            <button type="button" aria-label="Close order" className="grid h-10 w-10 place-items-center rounded-lg hover:bg-wash" onClick={() => setCartOpen(false)}><X className="h-5 w-5" /></button></div></div>
        <div className="grid flex-1 content-start gap-4 overflow-y-auto p-4">{phoneBox}{orderGroups}</div>
        <div className="border-t border-line bg-white p-4">{orderTotals}</div>
      </aside></div> : null}
  </div>;
}

// One product as a shop card: picture, best price, every supplier's price (tap one to order from
// that supplier) and an Add button that turns into a quantity stepper once it is in the order.
function ProductCard({ product, line, changed, onAdd, onBump }: { product: ProductComparison; line?: OrderLine; changed: boolean; onAdd: (supplierId?: string) => void; onBump: (delta: number) => void }) {
  const best = product.suppliers.find(s => s.supplierId === product.bestSupplierId) ?? product.suppliers[0];
  const many = product.suppliers.length > 1, pack = packSize(product.name);
  const [all, setAll] = useState(false);
  const prices = [...product.suppliers].sort((a, b) => a.latestPrice - b.latestPrice);
  const visible = all ? prices : prices.slice(0, 3);
  return <article className={`flex min-w-0 flex-col rounded-2xl border bg-white p-4 shadow-sm transition hover:shadow-md ${line ? "border-brand-500 ring-2 ring-brand-500/30" : "border-line"}`}>
    <div className="flex items-start gap-3">
      <ProductPicture name={product.name} aliases={product.aliases ?? []} size="lg" />
      <div className="min-w-0 flex-1">
        <h3 className="break-words font-semibold leading-snug"><span translate="no" data-vtv-name="">{product.name}</span></h3>
        <p className="mt-0.5 text-xs text-muted">{pack !== "—" ? `${pack} · ` : ""}{product.suppliers.length} supplier{many ? "s" : ""}</p>
        {product.aliases?.length ? <p className="truncate text-xs text-muted" title={`Also on invoices as: ${product.aliases.join(", ")}`}>Also: {product.aliases.join(", ")}</p> : null}
        {cheaperExists(product) && product.savingPercent > 0 ? <span className="mt-1.5 inline-block rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-800">Save {product.savingPercent}%</span>
          : changed ? <span className="mt-1.5 inline-block rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800">Price changed</span> : null}
      </div>
    </div>
    <div className="mt-4 flex items-end justify-between gap-2">
      <div className="min-w-0"><p className="text-xs font-semibold text-muted">{many ? "Best price" : "Last price"}</p>
        <p className="flex items-center gap-1 text-2xl font-bold tabular-nums">{money(product.bestPrice, product.currency)}<PriceTrend change={best?.changePercent ?? null} /></p>
        <p className="truncate text-xs text-muted">{many ? "from " : ""}<span translate="no" data-vtv-name="">{best?.supplierName}</span>{best ? ` · ${ukDate(best.latestOn)}` : ""}</p></div>
    </div>
    {many ? <ul className="mt-3 grid min-w-0 grid-cols-1 gap-1.5" aria-label={`Prices for ${product.name}`}>{visible.map(price => {
      const chosen = line?.supplierId === price.supplierId, cheapest = price.cheapest && cheaperExists(product);
      return <li key={price.supplierId} className="min-w-0"><button type="button" onClick={() => onAdd(price.supplierId)} aria-label={`Order ${product.name} from ${price.supplierName} at ${money(price.latestPrice, product.currency)}`}
        className={`flex min-h-10 w-full min-w-0 items-center gap-2 rounded-xl px-3 text-left text-sm transition ${chosen ? "bg-brand-700 text-white" : cheapest ? "bg-emerald-50 ring-1 ring-emerald-300 hover:bg-emerald-100" : "bg-wash hover:bg-brand-50"}`}>
        <span className="min-w-0 flex-1 truncate"><span translate="no" data-vtv-name="">{price.supplierName}</span></span>
        {cheapest && !chosen ? <span className="shrink-0 rounded bg-emerald-700 px-1.5 text-[10px] font-bold uppercase text-white">Cheapest</span> : null}
        {chosen ? <CheckCircle2 className="h-4 w-4 shrink-0" aria-label="in your order" /> : null}
        <span className="shrink-0 font-bold tabular-nums">{money(price.latestPrice, product.currency)}</span></button></li>; })}
      {prices.length > 3 ? <li><button type="button" className="text-xs font-semibold text-brand-700 underline" onClick={() => setAll(v => !v)}>{all ? "Show fewer" : `+${prices.length - 3} more supplier${prices.length - 3 === 1 ? "" : "s"}`}</button></li> : null}
    </ul> : null}
    <div className="mt-auto pt-4">{line ? <div className="flex items-center gap-2"><Stepper wide value={line.quantity} name={product.name} onMinus={() => onBump(-1)} onPlus={() => onBump(1)} />
        <p className="min-w-0 flex-1 text-right text-xs text-muted">In your order<span className="block truncate font-semibold text-slate-800"><span translate="no" data-vtv-name="">{line.supplierName}</span></span></p></div>
      : <Button type="button" className="min-h-11 w-full rounded-xl bg-brand-700 hover:bg-brand-800" onClick={() => onAdd()} aria-label={`Add ${product.name} to order`}><Plus className="h-5 w-5" />Add to order</Button>}</div>
  </article>;
}

function PriceTrend({ change }: { change: number | null }) {
  if (change === null || Math.abs(change) < 0.1) return null;
  return change > 0 ? <span className="inline-flex items-center text-xs font-bold text-red-600" title={`Up ${Math.abs(change)}% since the last invoice`}><ArrowUp className="h-4 w-4" aria-label="price up" />{Math.abs(change)}%</span>
    : <span className="inline-flex items-center text-xs font-bold text-emerald-700" title={`Down ${Math.abs(change)}% since the last invoice`}><ArrowDown className="h-4 w-4" aria-label="price down" />{Math.abs(change)}%</span>;
}

// Grey placeholder while prices load, shaped like the page so nothing jumps.
function LoadingSkeleton({ home }: { home: boolean }) {
  return <div className="grid gap-6" aria-busy="true" aria-label="Loading supplier prices">
    {home ? <div className="h-64 animate-pulse rounded-3xl bg-brand-100" /> : <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[0, 1, 2, 3].map(i => <div key={i} className="h-24 animate-pulse rounded-2xl bg-white" />)}</div>}
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{[0, 1, 2, 3, 4, 5].map(i => <div key={i} className="h-56 animate-pulse rounded-2xl bg-white" />)}</div>
    <p className="sr-only" role="status">Loading supplier prices…</p>
  </div>;
}

// Picture tile for a product: a food or item picture chosen from its name, else its first letter.
function ProductPicture({ name, aliases, size = "md" }: { name: string; aliases: string[]; size?: "sm" | "md" | "lg" }) {
  const icon = productIcon(`${name} ${aliases.join(" ")}`);
  const box = size === "lg" ? "h-14 w-14 rounded-2xl" : size === "sm" ? "h-9 w-9 rounded-lg" : "h-11 w-11 rounded-xl";
  const text = icon ? (size === "lg" ? "text-3xl" : size === "sm" ? "text-lg" : "text-2xl") : size === "sm" ? "text-sm" : "text-base";
  return <span aria-hidden="true" className={`grid shrink-0 place-items-center ${box} ${text} ${icon ? "bg-gradient-to-br from-wash to-brand-50" : `font-bold ${productTone(name)}`}`}>{icon ?? ((name.match(/\b(?!(?:litre|liter|ltr|kg|ml|cl|pack|pk|box|tub|case|bag|x)\b)[A-Za-z]{2,}/i)?.[0] ?? name.trim()).charAt(0).toUpperCase() || "?")}</span>;
}

// Quick + / - quantity control (going below 1 removes the item).
function Stepper({ value, name, onMinus, onPlus, wide = false }: { value: number; name: string; onMinus: () => void; onPlus: () => void; wide?: boolean }) {
  const button = `grid place-items-center hover:bg-brand-900 ${wide ? "h-11 w-11" : "h-9 w-9"}`;
  return <span className="inline-flex shrink-0 items-center rounded-xl bg-brand-700 text-white" role="group" aria-label={`Quantity of ${name}`}>
    <button type="button" onClick={onMinus} aria-label={value <= 1 ? `Remove ${name}` : `Less ${name}`} className={`${button} rounded-l-xl`}>{value <= 1 ? <Trash2 className="h-4 w-4" /> : <Minus className="h-4 w-4" />}</button>
    <span className={`text-center font-bold tabular-nums ${wide ? "min-w-10 text-base" : "min-w-7 text-sm"}`} aria-live="polite">{value}</span>
    <button type="button" onClick={onPlus} aria-label={`More ${name}`} className={`${button} rounded-r-xl`}><Plus className="h-4 w-4" /></button></span>;
}

// Small "add a mobile number" box with its own validation message.
function PhoneAsk({ label, help, onSave }: { label: string; help: string; onSave: (value: string) => Promise<string> }) {
  const [value, setValue] = useState(""), [error, setError] = useState(""), [saving, setSaving] = useState(false);
  return <form className="rounded-xl bg-amber-50 p-3" onSubmit={async event => { event.preventDefault(); setSaving(true); setError(await onSave(value)); setSaving(false); }}>
    <label className="block text-xs font-semibold text-amber-900">{label}
      <span className="mt-1 flex gap-2"><input type="tel" inputMode="tel" autoComplete="tel" value={value} onChange={e => setValue(e.target.value)} placeholder="07306 361031" maxLength={25} required className="field-control h-9 min-w-0 flex-1 text-sm" />
        <Button type="submit" disabled={saving} className="min-h-9 px-3 text-xs">{saving ? "Saving…" : "Save"}</Button></span></label>
    <p className="mt-1 text-xs text-amber-900/80">{help}</p>{error ? <p role="alert" className="mt-1 text-xs font-semibold text-red-700">{error}</p> : null}</form>;
}

