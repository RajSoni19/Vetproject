"use client";
// Scan / upload an invoice, read it, then review and save it to the company's
// database through ManualInvoiceWorkspace. Nothing is stored until the person
// presses Save. PDFs with real text are read here, and go to the AI reader only if
// their totals do not reconcile. Photos and scanned PDFs go to the AI reader, all
// pages together; if it is unavailable they are read on this device.
import {ukDate} from "@/lib/uk-date";
import { useEffect, useRef, useState } from "react";
import { Camera, ExternalLink, FileUp, Loader2, Plus, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ManualInvoiceWorkspace } from "@/components/manual-invoice-workspace";
import Link from "next/link";
import { cannotAddMessage, trialEndedMessage, trialEndedOn } from "@/lib/trial-notice";
import { documentNeedsReading, extractDocumentText, preparePagesForUpload } from "@/lib/document-extraction";
import { hasTotalsProblem, invoiceDraftFromAi, invoiceDraftFromText, type ChosenSupplier, type InvoiceDraft } from "@/lib/captured-invoice-draft";
import { parseAiInvoice, type AiInvoice } from "@/lib/ai-invoice";
import { businessForm } from "@/lib/browser-business";
import { aiCacheKey, readAiCache, writeAiCache } from "@/lib/ai-invoice-cache";
import { printedPageCount } from "@/lib/invoice-checks";
import { splitInvoiceText } from "@/lib/invoice-split";

type SupplierOption = { id: string; name: string; vat_number: string | null; status: string };
// The company's saved active suppliers (a few pages of 100).
async function loadSuppliers(companyId: string) {
  const all: SupplierOption[] = [];
  let after: string | null = null;
  for (let page = 0; page < 5; page++) {
    const query = new URLSearchParams({ kind: "supplier", limit: "100" });
    if (after) query.set("after", after);
    const response = await fetch(`/api/business/contacts?${query}`, { headers: { "x-company-id": companyId }, cache: "no-store" });
    if (!response.ok) break;
    const data = (await response.json()).data as { items: SupplierOption[]; after: string | null };
    all.push(...data.items.filter(item => item.status === "active"));
    after = data.after;
    if (!after) break;
  }
  return all.sort((a, b) => a.name.localeCompare(b.name));
}

const HMRC_VAT_CHECK = "https://www.tax.service.gov.uk/check-vat-number/enter-vat-details";
const ACCEPTED = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
const MAX_PAGES = 10;
const AI_TIMEOUT_MS = 58000; // the server allows Gemini 50s; slow replies must not fall back to on-device reading
const AI_FALLBACK_NOTE = "The AI reader was unavailable, so this was read on this device.";
const money = (value: number | null, currency: string) => value === null ? "" : new Intl.NumberFormat("en-GB", { style: "currency", currency: currency || "GBP" }).format(value);

// One read page: the main reading and the supplementary (totals) reading, split at the form feed.
// needsReading: a photo or scanned PDF (not a PDF with a real text layer). hasText: the on-device reading has been done.
type Page = { id: number; file: File; main: string; sparse: string; notes: string[]; needsReading: boolean; hasText: boolean };
type AiReading = { ids: string; invoice: AiInvoice; pageCount: number };
const browserStore = () => { try { return window.localStorage; } catch { return null; } };
const pageIds = (pages: Page[]) => pages.map(page => page.id).join("-");

// All pages as one document: main readings in page order, then all supplementary readings after one form feed.
export function combinedPageText(pages: { main: string; sparse: string }[]) {
  const main = pages.map(page => page.main).join("\n");
  const sparse = pages.map(page => page.sparse).filter(Boolean).join("\n");
  return sparse ? `${main}\n\f\n${sparse}` : main;
}

export function DatabaseInvoiceCapture({ companyId, companyName }: { companyId: string; companyName?: string }) {
  const [pages, setPages] = useState<Page[]>([]);
  const [status, setStatus] = useState("");
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState<InvoiceDraft | null>(null);
  const [copied, setCopied] = useState(false);
  const [suppliers, setSuppliers] = useState<SupplierOption[]>([]);
  // Chosen before scanning; kept for the next scan (several invoices from one supplier).
  const [supplierId, setSupplierId] = useState("");
  const supplierRef = useRef<ChosenSupplier | undefined>(undefined);
  const aiCheck = useRef<Promise<boolean> | null>(null), aiReading = useRef<AiReading | null>(null), aiFailed = useRef(false);
  const controller = useRef<AbortController | null>(null);
  const pagesRef = useRef<Page[]>([]);
  const nextId = useRef(1);
  // One PDF holding several separate invoices: which one is being checked and saved.
  const partRef = useRef(0), partsRef = useRef<{ number: string; date: string | null }[]>([]);
  const [parts, setParts] = useState<{ number: string; date: string | null }[]>([]), [partIndex, setPartIndex] = useState(0);
  const picker = useRef<HTMLInputElement>(null), camera = useRef<HTMLInputElement>(null);
  const morePicker = useRef<HTMLInputElement>(null), moreCamera = useRef<HTMLInputElement>(null);

  useEffect(() => () => { controller.current?.abort(); }, []);
  useEffect(() => { let active = true; void loadSuppliers(companyId).then(list => { if (active) setSuppliers(list); }, () => undefined); return () => { active = false; }; }, [companyId]);

  // Also learns whether this company may add invoices at all: a refusal (403) means the free trial
  // or subscription has ended, or the member's role cannot add invoices. Then nothing is read on the
  // device either (it could not be saved), and the page says why in plain words.
  const [blocked, setBlocked] = useState(""), blockedRef = useRef("");
  function checkAi() {
    aiCheck.current ??= fetch("/api/business/invoice-extract", { headers: { "x-company-id": companyId }, credentials: "same-origin", cache: "no-store", signal: AbortSignal.timeout(20000) })
      .then(async response => {
        if (response.status === 403) {
          const endedOn = await trialEndedOn();
          blockedRef.current = endedOn ? trialEndedMessage(endedOn) : cannotAddMessage; setBlocked(blockedRef.current);
          return false;
        }
        return response.ok && (await response.json())?.data?.available === true;
      }, () => false);
    return aiCheck.current;
  }
  useEffect(() => { aiCheck.current = null; blockedRef.current = ""; setBlocked(""); void checkAi(); }, [companyId]); // eslint-disable-line react-hooks/exhaustive-deps

  function chooseSupplier(id: string) {
    setSupplierId(id);
    const found = suppliers.find(item => item.id === id);
    supplierRef.current = found ? { id: found.id, name: found.name, vatNumber: found.vat_number ?? "" } : undefined;
  }

  function buildDraft(next: Page[]): InvoiceDraft {
    const source = next.length > 1 ? `${next[0].file.name} (+${next.length - 1} more page${next.length > 2 ? "s" : ""})` : next[0].file.name;
    const context = { companyName, supplier: supplierRef.current };
    const ai = aiReading.current?.ids === pageIds(next) ? aiReading.current : null;
    const text = ai ? "" : combinedPageText(next), split = ai ? [] : splitInvoiceText(text);
    partsRef.current = split.map(part => ({ number: part.number, date: part.date }));
    const index = Math.min(partRef.current, Math.max(0, split.length - 1));
    const parsed = ai ? invoiceDraftFromAi(ai.invoice, source, { ...context, pageCount: ai.pageCount, readBy: "gemini" })
      : invoiceDraftFromText(split.length ? split[index].text : text, split.length ? `${source} (invoice ${index + 1} of ${split.length})` : source, { ...context, ...(next.some(page => page.file.type === "application/pdf") ? {} : { pageCount: next.length }), readBy: next.some(page => page.needsReading) ? "tesseract" : "pdf-text" });
    const notes = [...new Set([...(!ai && aiFailed.current ? [AI_FALLBACK_NOTE] : []), ...(ai ? [] : next.flatMap(page => page.notes))])];
    return notes.length ? { ...parsed, warnings: [...notes, ...parsed.warnings] } : parsed;
  }

  function show(next: Page[]) {
    pagesRef.current = next; setPages(next);
    setDraft(next.length ? buildDraft(next) : null);
    setParts(next.length ? partsRef.current : []); setPartIndex(partRef.current);
  }

  // All pages together, in one request; a repeat of the same files uses the saved reading.
  // Nothing to read, or any failure, returns false: the caller reads on this device.
  async function readWithAi(list: Page[], abort: AbortController, force = false) {
    aiFailed.current = false;
    if ((!force && !list.some(page => page.needsReading)) || !await checkAi()) return false;
    const files = list.map(page => page.file), store = browserStore();
    let cacheKey: string | null = null;
    try {
      cacheKey = await aiCacheKey(companyId, files);
      const saved = store ? readAiCache(store, cacheKey) : null;
      if (saved) { aiReading.current = { ids: pageIds(list), ...saved }; return true; }
    } catch { cacheKey = null; }
    const attempt = new AbortController(), stop = () => attempt.abort();
    let timer = window.setTimeout(stop, AI_TIMEOUT_MS);
    abort.signal.addEventListener("abort", stop, { once: true });
    try {
      setStatus("Reading invoice… this can take up to a minute"); setProgress(30);
      const upload = await preparePagesForUpload(files, attempt.signal), form = new FormData();
      upload.pages.forEach((part, index) => form.append("page", part, `page-${index + 1}.${part.type === "application/pdf" ? "pdf" : "jpg"}`));
      setProgress(55);
      const send = async () => parseAiInvoice((await businessForm(companyId, "invoice-extract", form, attempt.signal))?.invoice);
      const unreconciled = (value: AiInvoice) => hasTotalsProblem(invoiceDraftFromAi(value, "", { companyName, pageCount: upload.pageCount }));
      let invoice = await send(), clean = !unreconciled(invoice);
      // Totals do not reconcile and no page is known to be missing: read it once more.
      if (!clean && (printedPageCount(invoice.page_info) ?? 0) <= upload.pageCount) {
        setStatus("Double-checking the totals"); setProgress(75);
        // The re-read is a bonus check: at most 15s, otherwise the first reading is kept.
        window.clearTimeout(timer); timer = window.setTimeout(stop, 15000);
        try { const second = await send(); if (!unreconciled(second)) { invoice = second; clean = true; } }
        catch { if (abort.signal.aborted) throw new Error("Stopped."); }
      }
      const reading = { invoice, pageCount: upload.pageCount };
      aiReading.current = { ids: pageIds(list), ...reading };
      // Only a reading that reconciles is reused; anything else is read afresh next time.
      if (clean && store && cacheKey) { try { writeAiCache(store, cacheKey, reading); } catch { /* storage full or blocked */ } }
      return true;
    } catch {
      if (!abort.signal.aborted) aiFailed.current = true;
      return false;
    } finally { window.clearTimeout(timer); abort.signal.removeEventListener("abort", stop); }
  }

  // The on-device reading, for every page that does not have one yet.
  async function readOnDevice(list: Page[], abort: AbortController) {
    for (const [index, page] of list.entries()) {
      if (page.hasText) continue;
      const label = list.length > 1 ? `Page ${index + 1}: ` : "", notes: string[] = [];
      setStatus(list.length > 1 ? `Reading page ${index + 1}` : "Reading the document"); setProgress(5);
      const text = await extractDocumentText(page.file, abort.signal, (message, percent) => { setStatus(label + message); setProgress(percent); }, notes);
      if (abort.signal.aborted) return false;
      const split = text.indexOf("\f");
      Object.assign(page, { main: split < 0 ? text : text.slice(0, split).trim(), sparse: split < 0 ? "" : text.slice(split + 1).trim(), notes, hasText: true });
    }
    return true;
  }

  // A text PDF whose totals do not reconcile gets one AI reading, kept only if it reconciles.
  async function recheckTextPdf(list: Page[], abort: AbortController) {
    if (list.some(page => page.needsReading) || !hasTotalsProblem(buildDraft(list))) return;
    setStatus("Double-checking the totals"); setProgress(90);
    if (await readWithAi(list, abort, true) && hasTotalsProblem(buildDraft(list))) aiReading.current = null;
    aiFailed.current = false;
  }

  // addPage: keep the pages already read and add this one as the next page.
  async function read(chosen: File | undefined, addPage = false) {
    if (!chosen) return;
    controller.current?.abort();
    setError(""); setCopied(false);
    if (!ACCEPTED.includes(chosen.type)) { setError("Choose a PDF, JPG, PNG or WEBP file."); return; }
    if (!chosen.size || chosen.size > 10 * 1024 * 1024) { setError("Choose a file no larger than 10 MB."); return; }
    await checkAi();
    if (blockedRef.current) return;
    if (addPage && pagesRef.current.length >= MAX_PAGES) { setError(`An invoice can have up to ${MAX_PAGES} pages.`); return; }
    if (!addPage) { aiReading.current = null; aiFailed.current = false; partRef.current = 0; show([]); }
    const abort = new AbortController(); controller.current = abort;
    const timer = window.setTimeout(() => abort.abort(), 150000);
    try {
      setStatus("Reading the document"); setProgress(5);
      const needsReading = await documentNeedsReading(chosen, abort.signal);
      const page: Page = { id: nextId.current++, file: chosen, main: "", sparse: "", notes: [], needsReading, hasText: false };
      const list = [...pagesRef.current, page];
      if (!await readWithAi(list, abort)) {
        if (abort.signal.aborted || !await readOnDevice(list, abort)) return;
        if (!(page.main + page.sparse).trim()) { setError("No readable text was found. Try a clearer photo, or enter the invoice manually."); return; }
        await recheckTextPdf(list, abort);
      }
      if (abort.signal.aborted) return;
      setProgress(95);
      show(list);
      setProgress(100);
    } catch (reason) {
      if (!abort.signal.aborted || controller.current === abort) setError(reason instanceof Error ? reason.message : "The document could not be read.");
    } finally { window.clearTimeout(timer); if (controller.current === abort) setStatus(""); }
  }

  async function removePage(id: number) {
    const page = pagesRef.current.find(item => item.id === id), list = pagesRef.current.filter(item => item.id !== id);
    const wasAi = aiReading.current !== null;
    aiReading.current = null;
    if (!wasAi || !list.length) { show(list); return; }
    // The AI reading covered the removed page, so read the remaining pages again.
    controller.current?.abort();
    const abort = new AbortController(); controller.current = abort;
    try {
      setError("");
      if (await readWithAi(list, abort) || (!abort.signal.aborted && await readOnDevice(list, abort))) show(list);
    } catch (reason) { if (!abort.signal.aborted) setError(reason instanceof Error ? reason.message : "The document could not be read."); }
    finally { if (controller.current === abort) setStatus(""); }
  }

  function choosePart(index: number) {
    partRef.current = index; setPartIndex(index);
    setDraft(buildDraft(pagesRef.current));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function reset() { partRef.current = 0; controller.current?.abort(); aiReading.current = null; aiFailed.current = false; show([]); setError(""); setStatus(""); setProgress(0); }

  const vatDigits = (draft?.supplierVatNumber ?? "").replace(/[^A-Za-z0-9]/g, "").toUpperCase().replace(/^GB/, "");
  const reading = Boolean(status);
  const progressBox = reading ? <div role="status" className="mt-4 rounded-md bg-brand-50 p-3 text-sm"><Loader2 className="mr-2 inline h-4 w-4 animate-spin" />{status}
    <div className="mt-2 h-2 rounded-full bg-white"><div className="h-2 rounded-full bg-brand-500 transition-all" style={{ width: `${progress}%` }} /></div>
    <Button type="button" variant="outline" className="mt-3" onClick={() => controller.current?.abort()}>Stop</Button></div> : null;
  const blockedBox = blocked ? <div role="alert" className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
    <p className="font-bold">Uploading invoices is paused</p><p className="mt-1">{blocked}</p>
    <Link href="/app/subscription" className="mt-3 inline-flex min-h-10 items-center rounded-lg bg-brand-700 px-4 font-semibold text-white hover:bg-brand-800">Go to Subscription</Link></div> : null;
  const errorBox = error ? <p role="alert" className="mt-4 rounded-md bg-red-50 p-3 text-sm text-red-800">{error}</p> : null;
  const first = pages[0];
  const more = pages.length > 1 ? ` + ${pages.length - 1} more page${pages.length > 2 ? "s" : ""}` : "";

  return <div className="grid min-w-0 gap-6">
    {!draft ? <Card className="p-5">
      <h2 className="text-xl font-bold">Scan or upload a supplier invoice or receipt</h2>
      <p className="mt-1 text-sm text-muted">Upload a PDF or photo. Check the details before saving. For multi-page invoices, start with page 1 and add the rest next.</p>
      <label className="mt-4 grid gap-1 text-sm font-semibold">Supplier (optional)
        <select className="field-control" value={supplierId} disabled={reading} onChange={e => chooseSupplier(e.target.value)}>
          <option value="">Not sure / new supplier – read it from the document</option>
          {suppliers.map(item => <option key={item.id} value={item.id}><span translate="no" data-vtv-name="">{item.name}</span></option>)}
        </select>
        <span className="text-xs font-normal text-muted">Choose the supplier first for the most accurate result: its saved name and VAT number are used, and only the invoice details are read from the photo.</span>
      </label>
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        <Button type="button" variant="outline" disabled={reading || !!blocked} onClick={() => camera.current?.click()}><Camera className="h-4 w-4" />Take a photo</Button>
        <Button type="button" disabled={reading || !!blocked} onClick={() => picker.current?.click()}><FileUp className="h-4 w-4" />Upload PDF or image</Button>
      </div>
      <input ref={camera} hidden type="file" accept="image/*" capture="environment" aria-label="Take invoice photo" onChange={e => { void read(e.currentTarget.files?.[0]); e.currentTarget.value = ""; }} />
      <input ref={picker} hidden type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" aria-label="Choose invoice file" onChange={e => { void read(e.currentTarget.files?.[0]); e.currentTarget.value = ""; }} />
      <p className="mt-3 text-xs text-muted">PDF, JPG, PNG or WEBP · up to 10 MB · PDFs up to 20 pages</p>
      {blockedBox}{progressBox}{errorBox}
    </Card> : null}

    {draft && first ? <>
      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="text-xl font-bold">{draft.receipt ? "Receipt read" : "Read"} from {first.file.name}{more}</h2><p className="text-sm text-muted">Check these against the document, then complete and save below.</p></div>
          <Button type="button" variant="outline" disabled={reading} onClick={reset}><RotateCcw className="h-4 w-4" />Scan another</Button>
        </div>
        {parts.length > 1 ? <div className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <p className="font-semibold">This file contains {parts.length} separate invoices.</p>
          <p className="mt-0.5">Each invoice is checked and saved on its own. Save this one, then choose the next.</p>
          <div className="mt-2 flex flex-wrap items-end gap-2">
            <label className="grid gap-1 text-xs font-semibold">Invoice to check
              <select className="field-control min-w-64 text-sm" value={partIndex} disabled={reading} onChange={e => choosePart(Number(e.target.value))}>
                {parts.map((part, index) => <option key={index} value={index}>{index + 1} of {parts.length}: {part.number}{part.date ? ` · ${ukDate(part.date)}` : ""}</option>)}
              </select></label>
            {partIndex < parts.length - 1 ? <Button type="button" variant="outline" disabled={reading} onClick={() => choosePart(partIndex + 1)}>Next invoice ({parts[partIndex + 1].number})</Button> : null}
          </div>
        </div> : null}
        <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 rounded-lg border border-brand-200 bg-brand-50 p-4 sm:grid-cols-3">
          {([[draft.supplierId ? "Supplier (chosen)" : "Supplier", draft.supplierName], [draft.receipt ? "Receipt date" : "Invoice date", ukDate(draft.issuedOn)], [draft.receipt ? "Receipt number" : "Invoice number", draft.number],
            ["Net (goods)", money(draft.summary.net, draft.currency)], ["VAT", money(draft.summary.vat, draft.currency)], ["Gross total", money(draft.summary.gross, draft.currency)]] as [string, string][])
            .map(([label, value]) => <div key={label} className="min-w-0"><dt className="text-xs font-medium text-muted">{label}</dt>
              <dd className={`mt-0.5 break-words tabular-nums ${value ? "font-semibold" : "text-sm text-amber-800"}`}>{value || "Not found — enter below"}</dd></div>)}
          <div className="col-span-2 min-w-0 sm:col-span-3"><dt className="text-xs font-medium text-muted">Supplier VAT number</dt>
            <dd className="mt-0.5 flex flex-wrap items-center gap-3"><span className={draft.supplierVatNumber ? "font-semibold" : "text-sm text-amber-800"}>{draft.supplierVatNumber || (draft.supplierId ? "Not saved for this supplier (add it on the Suppliers page)" : "Not found on the document")}</span>
              {/^\d{9}(?:\d{3})?$/.test(vatDigits) ? <a href={HMRC_VAT_CHECK} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 underline"
                onClick={() => { void navigator.clipboard?.writeText(vatDigits).then(() => setCopied(true), () => undefined); }}><ExternalLink className="h-3.5 w-3.5" />Check with HMRC</a> : null}
              {copied ? <span className="text-xs text-muted">Number copied — paste it into HMRC&apos;s checker.</span> : null}</dd></div>
        </dl>
        <div className="mt-4 rounded-lg border border-line p-3">
          <p className="text-sm font-semibold">Does this invoice have more pages?</p>
          <p className="mt-0.5 text-xs text-muted">Add each page before editing below; the items and totals are read again from all pages together.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button type="button" variant="outline" disabled={reading || pages.length >= MAX_PAGES} onClick={() => moreCamera.current?.click()}><Plus className="h-4 w-4" />Add next page (photo)</Button>
            <Button type="button" variant="outline" disabled={reading || pages.length >= MAX_PAGES} onClick={() => morePicker.current?.click()}><Plus className="h-4 w-4" />Add next page (file)</Button>
          </div>
          <input ref={moreCamera} hidden type="file" accept="image/*" capture="environment" aria-label="Take photo of next page" onChange={e => { void read(e.currentTarget.files?.[0], true); e.currentTarget.value = ""; }} />
          <input ref={morePicker} hidden type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" aria-label="Choose next page file" onChange={e => { void read(e.currentTarget.files?.[0], true); e.currentTarget.value = ""; }} />
          {progressBox}{errorBox}
        </div>
      </Card>
      <div className="grid min-w-0 items-start gap-6 xl:grid-cols-[0.6fr_1.4fr]">
        <Card className="grid min-w-0 gap-3 overflow-hidden p-2 xl:sticky xl:top-20 xl:max-h-[calc(100vh-6rem)] xl:overflow-y-auto">{pages.map((page, index) => <div key={page.id} className="min-w-0">
          {pages.length > 1 ? <div className="flex items-center justify-between px-1 pb-1 text-xs text-muted"><span className="font-semibold">Page {index + 1}</span>{index > 0 ? <button type="button" className="underline" disabled={reading} onClick={() => void removePage(page.id)}>Remove page</button> : null}</div> : null}
          <PagePreview file={page.file} label={`Uploaded invoice page ${index + 1}`} />
        </div>)}</Card>
        <ManualInvoiceWorkspace key={companyId + pages.map(page => page.id).join("-") + ":" + partIndex} companyId={companyId} path="/app/invoices/new" capturedDraft={draft} onScanAnother={reset} />
      </div>
    </> : null}
  </div>;
}

// The uploaded page as a picture (or the PDF itself). The temporary link to the file is made while
// the preview is on screen and made again whenever the page is shown again: Next keeps a page's
// state when you go back to it but runs its clean-up when you leave, which used to break the picture.
function PagePreview({ file, label }: { file: File; label: string }) {
  // tries: a failed picture gets one fresh link; if that fails too, a note replaces the broken image.
  const [url, setUrl] = useState(""), [tries, setTries] = useState(0);
  useEffect(() => { const link = URL.createObjectURL(file); setUrl(link); return () => { URL.revokeObjectURL(link); setUrl(""); }; }, [file, tries]);
  if (!url) return <div className="grid h-64 place-items-center rounded bg-wash text-sm text-muted">Loading preview…</div>;
  if (tries > 1) return <div className="grid gap-2 rounded bg-wash p-6 text-center text-sm text-muted"><p className="font-semibold text-slate-700">The picture of this page can&apos;t be shown in the browser.</p><p>The invoice was still read — check the details on the right against your paper copy.</p><a href={url} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand-700 underline">Open the file</a></div>;
  return file.type === "application/pdf"
    ? <iframe title={label} src={url} className="h-[70vh] w-full rounded" />
    : <img key={url} src={url} alt={label} className="max-h-[70vh] w-full rounded object-contain" onError={() => setTries(n => n + 1)} />;
}
