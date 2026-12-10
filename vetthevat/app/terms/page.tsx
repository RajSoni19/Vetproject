import type { Metadata } from "next";
import { LegalDocument, type LegalSection } from "@/components/legal-document";
import { COMPANY } from "@/lib/site-links";

export const metadata: Metadata = { title: "Terms and conditions · VET THE VAT", description: "The terms for using the VET THE VAT website, web app and mobile apps, provided by VETTING THE VAT LTD." };

const CONTACT = "admin@vetthevat.com";

// Business-to-business terms under the law of England and Wales.
// The company is not VAT registered: do not add VAT to prices until it is.
const sections: LegalSection[] = [
  { id: "about", title: "About us and these terms", body: [
    `VET THE VAT (the "service") is provided by ${COMPANY.name} ("we", "us"), a private limited company registered in England and Wales, company number ${COMPANY.number}. Registered office: ${COMPANY.registeredOffice}, United Kingdom. Email: ${CONTACT}.`,
    "These terms apply to the website, the web app and the VET THE VAT mobile apps. By creating an account or using the service you agree to them on behalf of yourself and the business you use it for. Our Privacy policy explains how we use personal data.",
    `We are not currently registered for VAT, so we do not charge VAT on our prices.`,
  ] },
  { id: "who-can-use", title: "Who can use the service", body: [
    "The service is for businesses and sole traders, not for personal or household use. You must be at least 18 and have authority to bind the business you register.",
    "You must give accurate details and keep them up to date.",
  ] },
  { id: "accounts", title: "Your account and your team", body: [
    ["Keep your password private. You are responsible for what happens in your account, and for telling us straight away if you think someone else has used it.", "Company owners can invite team members and choose what each one can see and do. You are responsible for the people you invite and for removing access when they no longer need it.", "Each person must use their own sign-in; do not share accounts."],
  ] },
  { id: "trial", title: "Free trial", body: [
    "New accounts can try the service free for 14 days. No card is needed and you will not be charged automatically when the trial ends.",
    "When the trial ends you can still sign in, view your records and download your reports, but adding, scanning and saving new invoices is paused until you choose a plan. We may offer one free trial per business.",
  ] },
  { id: "plans", title: "Plans, prices and payment", body: [
    ["Plans, monthly prices and limits (such as invoices per month, companies, team members and how much history you can see) are shown on our pricing page and on the Subscription page in the app when you choose a plan.", "Plans are paid monthly in advance in pounds sterling. Payments are taken by Stripe, and by subscribing you also agree to Stripe's terms. Your plan renews each month until you cancel.", "We do not add VAT because we are not VAT registered. If we register for VAT, we will tell you before any VAT is added to your payments.", "If a payment fails, we may pause adding new records until it is paid. Your existing records stay available to view and download.", "We may change prices or plan limits. We will tell you at least 30 days before a change affects you, and you can cancel before it does."],
  ] },
  { id: "cancel", title: "Cancelling and refunds", body: [
    "You can cancel at any time from the Subscription page. Your plan stays active until the end of the month you have paid for and is not renewed after that.",
    "Payments are not refundable for part of a month or for unused allowances, except where the law requires it or we have failed to provide the service as these terms describe. If you think you have been charged in error, contact us within 30 days.",
  ] },
  { id: "your-data", title: "Your records", body: [
    ["Your business owns the invoices, receipts, supplier and customer details and other records you put into the service. You give us permission to store and process them only to provide the service to you, to keep it secure and to support you.", "You confirm you have the right to upload them, including any personal data of your suppliers, customers or staff that they contain.", "You can download your records to Excel or PDF while your account is open. Please keep your own copies: you must keep your VAT records for as long as HMRC requires, and the service is not a substitute for your own record keeping.", "When you delete your account, your records are permanently erased within 30 days and cannot be recovered. See our Delete your account page."],
  ] },
  { id: "ai", title: "Invoice reading, calculations and advice", body: [
    ["The service reads invoices with AI (Google Gemini) or with text recognition on your device. Reading can be wrong or incomplete. You must check every value before you confirm an invoice, and you are responsible for what you confirm.", "VAT figures, reports, bank matching and price comparisons are worked out from the records you confirm. They help you prepare your returns but are not tax, accounting or legal advice. You (or your accountant) remain responsible for your VAT returns and for what you submit to HMRC.", "Supplier prices and order messages are based on your own invoices. You send orders yourself, for example through WhatsApp, and they are between you and your supplier."],
  ] },
  { id: "acceptable-use", title: "Acceptable use", body: [
    "You must not:",
    ["use the service for anything unlawful or fraudulent, or to upload records you have no right to use", "upload anything harmful, such as malware", "try to get into accounts, companies or data that are not yours, or test, probe or get round our security or plan limits", "overload the service, or copy or extract it with automated tools except through features we provide", "copy, resell or rebuild the service, or reverse engineer it except where the law allows"],
    "We may remove content or suspend access that breaks these rules.",
  ] },
  { id: "availability", title: "Availability and changes to the service", body: [
    "We work hard to keep the service available and secure, but we cannot promise it will always be uninterrupted or error free. We may need to pause it for maintenance, updates or reasons outside our control.",
    "We improve the service over time and may change or remove features. If we remove a main feature of your paid plan, we will tell you first and you can cancel; we will refund any month paid in advance that you cannot use.",
  ] },
  { id: "suspension", title: "Suspension and ending these terms", body: [
    ["You can stop using the service and delete your account at any time in Settings.", "We may suspend or close an account if these terms are seriously or repeatedly broken, if payment is not made, if the law requires it, or to protect the service or other users. Where reasonable, we will warn you first and give you time to download your records.", "We may stop providing the service entirely by giving at least 60 days' notice, with a refund of any period paid in advance after it ends.", "The sections on your records, invoice reading and advice, liability and law continue after these terms end."],
  ] },
  { id: "ip", title: "Our intellectual property", body: [
    "We (or our licensors) own the service, including its software, design, name and logo. We give you a non-exclusive, non-transferable right to use it for your business while your account is active and these terms are followed. If you send us feedback or ideas, we may use them without any obligation to you.",
  ] },
  { id: "third-parties", title: "Other services", body: [
    "The service relies on other providers such as Stripe, Google, WhatsApp and our hosting providers. Their own terms apply to your use of their services, and we are not responsible for services we do not control.",
  ] },
  { id: "liability", title: "Our liability", body: [
    ["Nothing in these terms limits liability for death or personal injury caused by negligence, for fraud, or for anything else that cannot be limited by law.", "We are not liable for loss of profits, revenue, business, goodwill or data, for any tax, penalty or interest charged to you, or for any indirect or consequential loss.", "We are not responsible for losses caused by values you confirmed without checking, records you did not keep a copy of, or your own submissions to HMRC.", "Otherwise, our total liability to you in any 12 months is limited to the amount you paid us for the service in those 12 months, or £100 if that is more.", "Apart from what these terms say, the service is provided without other promises or conditions, as far as the law allows."],
    "You are responsible for claims against us that arise from records you upload without the right to do so or from your breach of these terms.",
  ] },
  { id: "app-stores", title: "Mobile apps", body: [
    "If you download our app from the Apple App Store or Google Play, these terms are between you and us, not Apple or Google. We, not Apple or Google, are responsible for the app, its support and maintenance, and for any claims about it (including product claims, legal compliance and intellectual property). Apple and its subsidiaries are third-party beneficiaries of these terms and may enforce them against you. You must also follow the store's own terms, and confirm you are not in a country under a US government embargo and are not on any US government list of prohibited or restricted parties. If the app fails to match any warranty that applies, you can tell Apple, which may refund the app's price (if any); Apple has no other warranty obligation.",
  ] },
  { id: "changes", title: "Changes to these terms", body: [
    "We may update these terms. We will show the new date at the top and, for important changes, tell account holders at least 30 days before they take effect. If you keep using the service after that, the new terms apply; if you do not agree, you can cancel before they take effect.",
  ] },
  { id: "general", title: "General", body: [
    ["You may not transfer your rights under these terms without our consent. We may transfer ours to another business that takes over the service, and will tell you if we do.", "If a court finds part of these terms invalid, the rest still applies. If we do not enforce a right straight away, we can still enforce it later.", "These terms are the whole agreement between us about the service. Nobody else has rights under them, except Apple as described above.", "We are not responsible for delays or failures caused by events outside our reasonable control."],
  ] },
  { id: "law", title: "Law and disputes", body: [
    "These terms are governed by the law of England and Wales, and the courts of England and Wales have exclusive jurisdiction. If you have a problem, please contact us first and we will try to put it right.",
  ] },
  { id: "contact", title: "Contact us", body: [
    `${COMPANY.name}, ${COMPANY.registeredOffice}, United Kingdom. Company number ${COMPANY.number}. Email: ${CONTACT}.`,
  ] },
];

export default function TermsPage() {
  return <LegalDocument title="Terms and conditions" updated="9 December 2026" intro={[
    "Please read these terms before using VET THE VAT. They explain what you can expect from us and what we expect from you.",
  ]} sections={sections} />;
}
