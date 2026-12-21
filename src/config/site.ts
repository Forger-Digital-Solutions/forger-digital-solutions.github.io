import { emailConfig, getActiveEmail, getAllActiveEmails } from './email';
export { emailConfig, getActiveEmail, getAllActiveEmails };
export type { EmailRole, EmailRoutingEntry, FdsEmailConfig } from './email';

export const siteConfig = {
  name: "Forger Digital Solutions",
  shortName: "FDS",
  description: "Independent AI research and software engineering studio building the FDS Studio Intelligence Hub for game studios, specialized models, tools, and games.",
  siteUrl: "https://forgerdigitalsolutions.com",

  // --- Social profiles ---
  githubUrl: "https://github.com/forger-digital-solutions",
  youtubeUrl: "https://www.youtube.com/@Forger_Digital_Solutions",
  discordUrl: "https://discord.gg/E34XavFDpJ",
  linkedinUrl: "https://www.linkedin.com/in/edward-schmidt-5ba274425",
  // FDS TikTok profile URL. Intentionally empty until the founder confirms the
  // real handle — social components hide TikTok automatically while empty.
  // Never invent a username here.
  tiktokUrl: "https://www.tiktok.com/@forgerdigitalsolutions?_r=1&_t=ZP-997YyZZUZ2t",

  // --- FDS Development & Hardware Support ---
  // Direct support for FDS development, operations, and development hardware.
  // This is NOT charitable giving; see the disclosure on /support.
  supportUrl: "https://ko-fi.com/forgerdigitalsolutions", // legacy alias used by existing components
  kofiUrl: "https://ko-fi.com/forgerdigitalsolutions",
  cashAppHandle: "$ForgerDigital",
  cashAppUrl: "https://cash.app/$ForgerDigital",
  supportEmail: "support@forgerdigitalsolutions.com",
  contactEmail: "contact@forgerdigitalsolutions.com",
  grantsEmail: "grants@forgerdigitalsolutions.com",

  // --- Studio Intelligence Hub Pilot Booking ---
  // Free-tier Cal.com or Calendly URL supplied or authorized by the owner.
  // Intentionally empty until the owner activates and confirms the live booking
  // destination — never assume or fabricate a booking account URL. When empty,
  // booking CTAs route cleanly to /contact/?track=studio-intelligence-hub with
  // a direct email fallback to supportEmail.
  pilotBookingUrl: "",
  pilotEmailSubject: "FDS Studio Intelligence Hub — Pilot Call Request",
  pilotEmailBody: `Hi FDS,

I'd like to schedule a call to discuss a four-week FDS Studio Intelligence Hub pilot.

Studio / Team Name:
Primary Engine (Roblox Studio / Unreal Engine / Other):
Team Size:
Knowledge Sources in Scope (source code, technical docs, design docs):
Interested in Founding Studio Program (first 5 studios — 50% off applicable pilot fee): Yes / No
Preferred Call Times (with time zone):

Top engineering questions we'd like developers to answer faster:`,

  // --- Hardware donations ("Give Your Old Tech a Second Life") ---
  // Routed through the public support email. No physical address is ever
  // published; logistics are coordinated privately after initial contact.
  hardwareDonationSubject: "FDS Hardware Donation",
  hardwareDonationBody: `Hi FDS,

I'd like to donate some technology. Details:

Device(s) / model(s):
Basic specifications:
Working condition:
Approximate location (city/region):
Shipping possible: Yes / No

Anything else we should know:`,
  // Examples shown on /support/hardware. Keep in sync with page copy.
  hardwareExamples: [
    "Laptops",
    "Mobile workstations",
    "Desktop workstations",
    "GPUs",
    "Servers",
    "SSDs / NVMe drives",
    "RAM",
    "Networking hardware",
    "Monitors",
    "Development boards",
    "Other usable computing equipment"
  ],

  author: "Edward Schmidt",
  location: "New Jersey, United States",
  // Path to the founder photo in /public (e.g. "/images/brand/edward-schmidt.png").
  // Leave empty to show a monogram avatar on the About page instead.
  authorImage: "/images/brand/edward-schmidt.png",
  ogImage: "/images/og/fds-default.jpg",

  // --- Community Impact initiatives (future concepts, not active programs) ---
  communityImpactStatus: "Exploring",

  // --- Visitor counter ---
  // Free no-signup counter API key. Change this to a unique string if needed.
  visitorCounterKey: "fds_website_visits",

  // --- Community Projects Fund ---
  // Community-project funding is intentionally DISABLED. It must stay separate
  // from ordinary FDS development/hardware support until a real, approved
  // mechanism exists (dedicated account, fiscal sponsorship, transparent
  // ledger, etc.). Do not set communityFundingActive to true without both a
  // real mechanism AND communityFundingUrl populated.
  communityFundingActive: false,
  communityFundingStatus: "Funding Structure in Development",
  // Future fields — leave empty until real values exist:
  communityFundingUrl: "",
  communityLedgerUrl: "",
  communityWalletAddress: "",
  communityWalletNetwork: "",
  communityWalletType: "",
  communityWalletThreshold: "" // e.g. future "2-of-3" or "3-of-5" — not selected yet
};
