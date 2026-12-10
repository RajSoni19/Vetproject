import type { Metadata } from "next";
import { LegalDocument, type LegalSection } from "@/components/legal-document";
import { COMPANY } from "@/lib/site-links";

export const metadata: Metadata = { title: "Privacy policy · VET THE VAT", description: "How VETTING THE VAT LTD collects, uses and protects personal data in the VET THE VAT website and apps." };

const CONTACT = "admin@vetthevat.com";

// Written for UK GDPR and the Data Protection Act 2018, and for App Store / Google Play review.
// Keep it in step with what the app really does (services used, cookies, deletion).
const sections: LegalSection[] = [
  { id: "who-we-are", title: "Who we are", body: [
    `VET THE VAT is provided by ${COMPANY.name}, a private limited company registered in England and Wales (company number ${COMPANY.number}). Registered office: ${COMPANY.registeredOffice}, United Kingdom.`,
    `For anything about your personal data, email ${CONTACT} or write to us at the registered office.`,
    "We are the controller of the personal data about the people who use VET THE VAT (account holders and team members) and of website enquiries. For the business records you put into VET THE VAT (invoices, receipts, supplier and customer details, bank statements), your business is the controller and we process them for you, only to provide the service.",
  ] },
  { id: "what-we-collect", title: "Personal data we collect", body: [
    "Account and team:",
    ["Your name, email address and a securely scrambled (hashed) version of your password.", "Your preferred language, the companies you belong to, your role and what you may access (VAT, ORS or both).", "Invitations you send to team members (their email address and role)."],
    "Business records you add (processed for your business):",
    ["Supplier and customer invoices and receipts, including photos and PDFs you upload, and the details read from them (names, addresses, VAT numbers, amounts).", "Supplier contacts, including phone numbers for WhatsApp orders, and orders you send.", "Bank statements you upload for bank VAT matching.", "Your company's details, such as its name, address, company number and VAT number."],
    "Billing:",
    ["Your plan, free trial dates and payment status. Card payments are taken by Stripe; we never see or store your full card number."],
    "Technical and security:",
    ["Sign-in sessions (device and browser details, times), security and activity logs (for example sign-ins, password changes, invoices confirmed), and limits that stop misuse.", "Support messages and attachments you send us."],
    "Website enquiries:",
    ["If you send an enquiry, your name, business email, phone number, business name, the service you are interested in, your message and your contact consent."],
  ] },
  { id: "how-we-use", title: "How we use personal data and our lawful bases", body: [
    ["To create and run your account, your companies and your team, and to provide every feature you use: contract.", "To read invoices and receipts you choose to scan, calculate VAT, build reports and price comparisons, and prepare orders: contract (and, for business records, your business's instructions).", "To take payments and manage plans and trials: contract.", "To keep the service secure, prevent fraud and misuse, and fix problems: our legitimate interests in running a safe and reliable service.", "To send messages about your account, such as email verification, password resets, invitations and important service changes: contract and legitimate interests.", "To reply to enquiries and support requests: legitimate interests (and your consent, where you gave it).", "To keep records we must keep by law, such as payment and accounting records: legal obligation."],
    "We do not sell personal data, and we do not use it for advertising.",
  ] },
  { id: "ai-reading", title: "Reading invoices with AI", body: [
    "When you scan a photo or scanned PDF, it is sent from our server to Google's Gemini API so the invoice details can be read for you to check. We do not keep these images as part of this step or record their contents in our logs. Google processes them under its Gemini API terms for paid services.",
    "PDFs that contain real text are usually read on your own device and are sent to Google only if their totals cannot be confirmed. If AI reading is unavailable, photos are read on your own device instead. The details read from a file may be kept in your browser for up to 24 hours so the same file is not read twice.",
    "AI reading can make mistakes. You must check every value before you confirm an invoice; nothing is added to your VAT reports until you confirm it.",
  ] },
  { id: "lead-enquiries", title: "Website enquiries", body: [
    "If you send an enquiry through our website, we use your details only to reply and to discuss the services you asked about. Sending an enquiry does not create an account, give access to any records or subscribe you to a newsletter.",
    `Enquiries are stored on our servers with restricted access, and a notification is sent to ${CONTACT} by email (Resend). Cloudflare Turnstile checks that the form is sent by a person, and we limit repeated sending using scrambled (hashed) network and email identifiers. After sending, a confirmation cookie with no personal details is kept for 10 minutes. Your enquiry is not stored in your browser or put in the page address.`,
    "Please do not send passwords, bank details or original financial documents through the enquiry form.",
  ] },
  { id: "sharing", title: "Who we share personal data with", body: [
    "We use carefully chosen service providers (processors) who act only on our instructions:",
    ["Hosting and databases: our website and app hosting provider (Vercel) and our database server provider.", "Google: the Gemini API (reading invoices) and Google Translate (only when you choose a language other than English, the text on the page is sent to Google to translate it).", "Stripe: payments and subscriptions.", "Resend: sending account emails.", "Cloudflare Turnstile: protecting forms from automated abuse."],
    "We share data with your team: people you invite to a company can see that company's records, according to the access you give them. If you send an order on WhatsApp, the message is opened in WhatsApp on your device and sent by you.",
    "We may also share data if the law requires it, to protect our rights or users' safety, or with a buyer if our business is sold (they would have to protect it in the same way).",
  ] },
  { id: "transfers", title: "International transfers", body: [
    "Some of our providers (for example Google, Stripe and Vercel) may process data outside the UK, including in the United States. Where they do, we rely on UK adequacy regulations or on the UK International Data Transfer Agreement or Addendum, or equivalent safeguards, so your data stays protected.",
  ] },
  { id: "retention", title: "How long we keep data", body: [
    ["Account and business records: for as long as your account is open.", "When you delete your account: your name, email address and password are removed straight away, and the records of companies you own are permanently erased within 30 days.", "Payment and accounting records: as long as tax and company law require, usually 6 years.", "Security and activity logs: kept so we can protect the service; after an account is deleted they no longer show the person's name or email address.", "Website enquiries: until we have dealt with your enquiry and any follow-up, then deleted unless you become a customer.", "Copies in secure backups are overwritten in the normal course of time."],
  ] },
  { id: "rights", title: "Your rights", body: [
    "Under UK data protection law you can ask us to:",
    ["give you a copy of your personal data (access)", "correct data that is wrong", "delete your data", "restrict or object to how we use it", "send your data to you or another provider in a usable format (portability)", "withdraw consent, where we rely on it"],
    `To use these rights, email ${CONTACT}. We reply within one month. You can download your business records to Excel or PDF yourself at any time, and you can delete your account yourself in Settings (see the Delete your account page).`,
    "If your request is about records your business controls (for example, a supplier asking about their details on an invoice), we will pass it to that business or help them answer it.",
    "If you are unhappy with how we use your data, please contact us first. You can also complain to the Information Commissioner's Office (ICO): ico.org.uk, telephone 0303 123 1113.",
  ] },
  { id: "cookies", title: "Cookies and storage on your device", body: [
    "We only use cookies and device storage that the service needs. We do not use advertising or tracking cookies.",
    ["Sign-in cookie: keeps you signed in securely (expires when your session ends, at most 5 days).", "Language cookies: remember the language you chose; if you use Google Translate, Google sets a cookie that remembers the translation language.", "Enquiry confirmation cookie: a short-lived cookie (10 minutes) after you send an enquiry.", "Browser storage: your draft order list, display choices (such as the period and layout you picked) and the 24-hour invoice reading cache stay on your device."],
  ] },
  { id: "security", title: "How we protect data", body: [
    "Data is sent over encrypted connections. Passwords are stored only as strong one-way hashes. Each company's records are separated in the database so that only its own members can reach them, and members only see the parts their role allows. Access by our staff is limited to what is needed to run and support the service.",
    "No system is perfectly secure. If a breach puts your data at risk, we will tell you and the ICO where the law requires it.",
  ] },
  { id: "children", title: "Children", body: [
    "VET THE VAT is a business service for people aged 18 or over. We do not knowingly collect data from children. If you think a child has given us personal data, contact us and we will delete it.",
  ] },
  { id: "changes", title: "Changes to this policy", body: [
    "We may update this policy when the service or the law changes. We will show the new date at the top and, for important changes, tell account holders by email or in the app before they take effect.",
  ] },
  { id: "contact", title: "Contact us", body: [
    `${COMPANY.name}, ${COMPANY.registeredOffice}, United Kingdom. Email: ${CONTACT}.`,
  ] },
];

export default function PrivacyPage() {
  return <LegalDocument title="Privacy policy" updated="9 December 2026" intro={[
    "This policy explains what personal data VET THE VAT collects, why, who we share it with and the choices you have. It covers the website, the web app and the VET THE VAT mobile apps.",
  ]} sections={sections} />;
}
