import prisma from "../utils/prisma";

const PAGES = [
  {
    slug: "about-eventora",
    title: "About Eventora Bangladesh",
    eyebrow: "Our Story",
    subtitle:
      "Bangladesh's all-in-one event management marketplace and 0.18-second AI guest photo delivery platform serving 64 districts.",
    metaTitle: "About Eventora Bangladesh | Event Management & AI Photo Finder",
    metaDescription:
      "Discover how Eventora transforms weddings, receptions, corporate summits, and family celebrations across Bangladesh with transparent BDT pricing and AI photo delivery.",
    content: [
      "## Who We Are",
      "**Eventora** brings together curated wedding & event packages, verified catering and stage teams, real-time date stock protection, and instant **AI Facial Recognition Photo Delivery** in one unified platform.",
      "",
      "## Why Hosts Choose Eventora",
      "- **Zero Double-Booking:** Every service and vendor slot is protected by atomic date-wise stock locks.",
      "- **Transparent BDT Pricing:** Clear per-guest catering rates and fixed decoration tiers with zero hidden markups.",
      "- **3-Stage bKash Milestone Protection:** Pay 30% to lock your date, 50% before event prep, and 20% on event day.",
      "- **Instant AI Photo Cloud:** Guests scan an event QR code, snap one selfie, and download every HD photo they appear in within seconds.",
      "",
      "## Serving All 64 Districts",
      "From luxury hotel ballrooms in **Dhaka (Gulshan, Banani, Dhanmondi, Uttara)** to destination celebrations in **Chittagong, Sylhet, Cox's Bazar, Rajshahi, and Khulna**, Eventora coordinates every detail end-to-end.",
      "",
      "> Planning an upcoming celebration? [Build your custom event](/events/new) or [explore ready packages](/packages) today.",
    ].join("\n"),
  },
  {
    slug: "how-ai-photo-finder-works",
    title: "How AI Photo Finder Works",
    eyebrow: "AI Technology",
    subtitle:
      "No more waiting weeks for pendrives or scrolling through 5,000 wedding photos. Find every HD photo of yourself in 0.18 seconds.",
    metaTitle: "How Eventora AI Photo Finder Works | Selfie Event Photo Search",
    metaDescription:
      "Learn how Eventora's 512-dimensional facial recognition matches wedding and corporate event guests with their HD photos instantly.",
    content: [
      "## 3 Simple Steps for Event Guests",
      "1. **Scan the Event QR Standee** placed on reception tables or enter the Event ID on the [AI Photo Finder Portal](/guest).",
      "2. **Take or Upload One Quick Selfie** directly from your mobile browser — no app download or login required.",
      "3. **Download Your HD Photos Instantly** — our AI filters the entire event gallery and shows only the photos you appear in.",
      "",
      "## Built for Low-Light & Bridal Makeup",
      "Eventora indexes every uploaded event photo into encrypted **512-dimensional facial vector embeddings**, enabling accurate matching across stage spotlights, candid group shots, and evening receptions.",
      "",
      "## Optional Host Gallery PIN",
      "Hosts can set a private **4–6 digit Gallery PIN** directly from their Event Dashboard so only invited guests with the PIN can search the gallery.",
      "",
      "> Guest selfies are processed in memory and **never permanently stored** on our servers.",
    ].join("\n"),
  },
  {
    slug: "bkash-milestone-payment-guide",
    title: "3-Stage bKash Milestone & Invoice Guide",
    eyebrow: "Payments & Billing",
    subtitle:
      "Structured, transparent milestone payments designed for Bangladeshi weddings and corporate events — with instant verified A4 invoices.",
    metaTitle: "3-Stage bKash Payment & Invoice Guide | Eventora Bangladesh",
    metaDescription:
      "Understand Eventora's 30% booking advance, 50% pre-event installment, 20% final settlement, bKash checkout, and office cash receipts.",
    content: [
      "## How Eventora Milestone Payments Work",
      "Instead of demanding 100% upfront or handling risky informal cash deals, Eventora splits every booking into **3 protected stages**:",
      "- **Stage 1 — Booking Advance (30%):** Immediately locks your event date, reserves daily service stock, and **auto-activates AI Photo Cloud**.",
      "- **Stage 2 — Pre-Event Installment (50%):** Due 3–7 days before your event to confirm catering ingredients, floral stage fabrication, and crew dispatch.",
      "- **Stage 3 — Final Settlement (20%):** Cleared on event day upon setup completion.",
      "",
      "## Supported Payment Channels",
      "- **bKash Tokenized Checkout:** Instant digital verification with automatic invoice generation.",
      "- **Verified Office Cash / Bank Transfer:** Pay directly at our Banani office; our Admin records the receipt in your event ledger immediately.",
      "",
      "## Verified A4 Digital Invoices",
      "Every payment automatically generates a unique `INV-...` receipt number downloadable as a print-ready A4 PDF from your [Event Dashboard](/dashboard/events).",
    ].join("\n"),
  },
  {
    slug: "cancellation-and-refund-policy",
    title: "Cancellation & Refund Policy",
    eyebrow: "Booking Protection",
    subtitle:
      "Fair, transparent cancellation timelines, automatic date stock release, and 48-hour unpaid booking hold rules.",
    metaTitle: "Cancellation & Refund Policy | Eventora Bangladesh",
    metaDescription:
      "Read Eventora's clear cancellation tiers, refund timelines, and unpaid draft hold expiry rules.",
    content: [
      "## Refund Eligibility Tiers",
      "- **14+ Days Before Event Date:** 100% refund of paid advance/installments (minus non-recoverable third-party gateway fees if applicable).",
      "- **7 to 13 Days Before Event Date:** 50% refund of the paid booking advance to cover early vendor reservations.",
      "- **Within 7 Days of Event Date:** Non-refundable, as catering procurement, floral sourcing, and crew rosters are already locked.",
      "",
      "## Instant Date Stock Release",
      "When a host cancels a booking from their dashboard, reserved service stock slots are atomically released back to live inventory immediately.",
      "",
      "## 48-Hour Unpaid Draft Hold",
      "Unpaid bookings (`BOOKING_IN_PROGRESS`) hold selected date stock for **48 hours**. If the 30% Booking Advance is not completed within 48 hours, the hold expires automatically.",
      "",
      "> Approved refunds are processed back via bKash or bank transfer within **5–7 business days**.",
    ].join("\n"),
  },
  {
    slug: "terms-and-conditions",
    title: "Terms & Conditions",
    eyebrow: "Legal & Booking Policy",
    subtitle:
      "Service agreements covering event bookings, live date stock allocation, vendor quality standards, and AI Photo Cloud usage.",
    metaTitle: "Terms & Conditions | Eventora Bangladesh",
    metaDescription:
      "Review Eventora's official terms of service for event planning, milestone payments, and AI photo sharing.",
    content: [
      "## 1. Booking Confirmation & Date Stock",
      "An event date and its selected services are officially confirmed once the **30% Booking Advance** is recorded in the Eventora ledger.",
      "",
      "## 2. Guest Count & Catering Adjustments",
      "Hosts may adjust guest counts prior to the 50% Pre-Event installment deadline. Per-guest catering totals recalculate transparently based on selected menu tiers.",
      "",
      "## 3. AI Photo Cloud Access",
      "AI Photo Cloud storage is unlocked exclusively through booked Eventora packages or paid event services — no standalone free storage accounts are provided.",
      "",
      "## 4. Force Majeure & Date Rescheduling",
      "In case of unforeseen emergencies, hosts may request a date reschedule subject to live service stock availability on the new date.",
    ].join("\n"),
  },
  {
    slug: "privacy-and-biometric-policy",
    title: "Privacy & Biometric Security",
    eyebrow: "Trust & Data Protection",
    subtitle:
      "How Eventora protects your family event photos, temporary biometric selfie vectors, and payment records.",
    metaTitle: "Privacy & Biometric Security Policy | Eventora Bangladesh",
    metaDescription:
      "Learn how Eventora safeguards wedding galleries, facial matching vectors, and customer account privacy.",
    content: [
      "## Zero Permanent Selfie Storage",
      "When a guest searches for photos on `/guest`, Eventora generates a temporary facial vector to match event images in **0.18 seconds** and immediately deletes the uploaded selfie from cloud storage.",
      "",
      "## Host-Controlled Gallery Privacy",
      "- Galleries are accessible only via the unique Event ID or table QR standee.",
      "- Hosts can enable a **4–6 digit Gallery PIN** at any time from their Event Dashboard.",
      "- Public biometric search endpoints are protected with strict IP rate limiting.",
      "",
      "## Account & Payment Data Security",
      "Passwords are salted and hashed with **bcrypt**, sessions use signed JWT + `httpOnly` refresh cookies, and all admin operations are recorded in immutable **Audit Logs**.",
    ].join("\n"),
  },
  {
    slug: "corporate-events-and-summits",
    title: "Corporate Events, Launches & Summits",
    eyebrow: "Enterprise Solutions",
    subtitle:
      "Executive townhalls, product launches, gala dinners, LED walls, live streaming, and instant AI attendee photo delivery.",
    metaTitle: "Corporate Event Management Bangladesh | Eventora Enterprise",
    metaDescription:
      "Plan seamless corporate conferences, product launches, and executive galas in Dhaka with transparent BDT invoicing and AI attendee photo delivery.",
    content: [
      "## End-to-End Corporate Production",
      "- **Audio-Visual & Stage:** P3 LED video walls, concert-grade line-array sound, wireless podium mics, and 4K multi-cam livestreaming.",
      "- **Executive Catering:** Live barista coffee bars, corporate buffet luncheons, and VIP plated dinners.",
      "- **Instant Attendee AI Photos:** Attendees scan a badge QR code after the keynote and download their stage and networking photos immediately for LinkedIn.",
      "",
      "## Corporate VAT Invoices & PO Support",
      "Eventora provides itemized BDT quotations, official company invoices (`CompanyInfo` legal & TIN details), and milestone billing tailored for corporate finance teams.",
      "",
      "> Planning a company summit or launch? [Explore Corporate Events](/events) or click **Talk to Planner** for a custom enterprise proposal.",
    ].join("\n"),
  },
  {
    slug: "become-a-verified-partner",
    title: "Become a Verified Eventora Partner",
    eyebrow: "Vendor Network",
    subtitle:
      "Join Bangladesh's fastest-growing managed event network for photographers, cinematographers, caterers, florists, and sound engineers.",
    metaTitle: "Become a Verified Event Partner | Eventora Bangladesh",
    metaDescription:
      "Partner with Eventora as a verified wedding photographer, decorator, caterer, or AV specialist in Bangladesh.",
    content: [
      "## Who Can Partner With Eventora",
      "- **Photography & 4K Cinematography Teams** ready to deliver high-res galleries for AI Photo Cloud.",
      "- **Stage Decorators & Floral Architects** specializing in Nikah, Gaye Holud, Reception, and Corporate stages.",
      "- **Royal Catering & Live Station Chefs** offering Shahi Kacchi, BBQ, and continental buffets.",
      "- **Lighting, Sound & Entertainment Crews** across Dhaka, Chittagong, Sylhet, and nationwide.",
      "",
      "## Partner Benefits",
      "- Guaranteed bookings backed by Eventora's **3-stage milestone escrow**.",
      "- Transparent crew assignments, timely wage & bonus settlements, and zero payment chasing.",
      "- Verified portfolio exposure to thousands of active Bangladeshi event hosts.",
      "",
      "> Ready to join? Reach out via **Talk to Planner** on the homepage or email `support@eventora.com.bd` with your portfolio.",
    ].join("\n"),
  },
];

async function run() {
  console.log("Seeding Eventora Dynamic CMS Pages & Footer Columns...");

  const pageMap = new Map<string, string>();
  for (const p of PAGES) {
    const upserted = await prisma.dynamicPage.upsert({
      where: { slug: p.slug },
      update: {
        title: p.title,
        eyebrow: p.eyebrow,
        subtitle: p.subtitle,
        content: p.content,
        metaTitle: p.metaTitle,
        metaDescription: p.metaDescription,
        isPublished: true,
      },
      create: {
        ...p,
        isPublished: true,
      },
    });
    pageMap.set(p.slug, upserted.id);
  }

  // Rebuild the 3 clean Footer Columns with tagged Dynamic Pages + core routes
  await prisma.footerSection.deleteMany({});

  const marketplace = await prisma.footerSection.create({
    data: { title: "Marketplace", sortOrder: 1, isActive: true },
  });
  const platform = await prisma.footerSection.create({
    data: { title: "Platform & AI", sortOrder: 2, isActive: true },
  });
  const companyLegal = await prisma.footerSection.create({
    data: { title: "Company & Legal", sortOrder: 3, isActive: true },
  });

  await prisma.footerLink.createMany({
    data: [
      // Column 1: Marketplace
      { sectionId: marketplace.id, label: "Wedding Packages", customUrl: "/events/wedding", sortOrder: 1 },
      { sectionId: marketplace.id, label: "All Packages", customUrl: "/packages", sortOrder: 2 },
      { sectionId: marketplace.id, label: "Services Catalog", customUrl: "/services", sortOrder: 3 },
      { sectionId: marketplace.id, label: "Food & Catering", customUrl: "/food", sortOrder: 4 },
      { sectionId: marketplace.id, label: "Build Custom Event", customUrl: "/events/new", sortOrder: 5 },
      {
        sectionId: marketplace.id,
        label: "Corporate Events",
        pageId: pageMap.get("corporate-events-and-summits")!,
        sortOrder: 6,
      },

      // Column 2: Platform & AI
      { sectionId: platform.id, label: "AI Photo Finder", customUrl: "/guest", sortOrder: 1 },
      {
        sectionId: platform.id,
        label: "How AI Photo Works",
        pageId: pageMap.get("how-ai-photo-finder-works")!,
        sortOrder: 2,
      },
      {
        sectionId: platform.id,
        label: "3-Stage Payment Guide",
        pageId: pageMap.get("bkash-milestone-payment-guide")!,
        sortOrder: 3,
      },
      { sectionId: platform.id, label: "Platform Guide", customUrl: "/guide", sortOrder: 4 },
      { sectionId: platform.id, label: "Event Journal", customUrl: "/blog", sortOrder: 5 },

      // Column 3: Company & Legal
      {
        sectionId: companyLegal.id,
        label: "About Eventora",
        pageId: pageMap.get("about-eventora")!,
        sortOrder: 1,
      },
      {
        sectionId: companyLegal.id,
        label: "Become a Partner",
        pageId: pageMap.get("become-a-verified-partner")!,
        sortOrder: 2,
      },
      {
        sectionId: companyLegal.id,
        label: "Cancellation & Refund",
        pageId: pageMap.get("cancellation-and-refund-policy")!,
        sortOrder: 3,
      },
      {
        sectionId: companyLegal.id,
        label: "Terms & Conditions",
        pageId: pageMap.get("terms-and-conditions")!,
        sortOrder: 4,
      },
      {
        sectionId: companyLegal.id,
        label: "Privacy & Security",
        pageId: pageMap.get("privacy-and-biometric-policy")!,
        sortOrder: 5,
      },
    ],
  });

  console.log(`Done! Seeded ${PAGES.length} Dynamic Pages and 3 Footer Columns with tagged links.`);
}

run()
  .catch((err) => {
    console.error("Failed to seed CMS pages:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
