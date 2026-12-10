import React, { useState } from 'react';
import { Link } from 'react-router-dom';

const POLICY_SECTIONS = [
  { id: 'info-we-collect', num: '1', title: 'Information We Collect' },
  { id: 'how-we-use-data', num: '2', title: 'How We Use Your Data' },
  { id: 'kyc-payment-security', num: '3', title: 'KYC & Payment Security' },
  { id: 'data-sharing', num: '4', title: 'Data Sharing' },
  { id: 'rights-deletion', num: '5', title: 'Your Rights & Data Deletion' },
  { id: 'privacy-contact', num: '6', title: 'Contact for Privacy Inquiries' }
];

export default function PrivacyPolicyPage() {
  const [mobileTocOpen, setMobileTocOpen] = useState(false);

  const scrollToSection = (id) => {
    setMobileTocOpen(false);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <main className="min-h-screen bg-[#F8FAFC] py-8 px-3 sm:px-6 flex-1">
      <div className="max-w-6xl mx-auto flex flex-col gap-6">
        {/* Header Banner */}
        <section className="bg-[#134252] text-white rounded-3xl p-6 sm:p-8 shadow-md">
          <div className="flex flex-wrap items-center gap-2.5 mb-3">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#28B49E]/25 text-[#28B49E] text-[11px] font-extrabold uppercase tracking-wider">
              <span className="material-symbols-outlined text-[15px]">shield_lock</span>
              <span>Rentables Trust &amp; Privacy</span>
            </span>
            <span className="px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[#F4A255] text-[11px] font-extrabold">
              Last Updated: December 2026
            </span>
          </div>
          <h1 className="font-heading font-extrabold text-2xl sm:text-4xl tracking-tight">
            Privacy Policy
          </h1>
          <p className="text-xs sm:text-sm text-white/80 mt-2 max-w-2xl leading-relaxed">
            This Privacy Policy explains how Rentables collects, uses, secures, and protects your personal information when you rent, list gear, verify your identity, or place orders on our marketplace.
          </p>
        </section>

        {/* Mobile Collapsible Table of Contents */}
        <div className="md:hidden bg-white rounded-2xl border border-[#134252]/12 shadow-xs overflow-hidden">
          <button
            type="button"
            onClick={() => setMobileTocOpen((v) => !v)}
            className="w-full px-4 py-3.5 flex items-center justify-between text-xs font-extrabold text-[#134252]"
          >
            <span className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px] text-[#28B49E]">toc</span>
              <span>Jump to Policy Section</span>
            </span>
            <span className="material-symbols-outlined text-[18px]">
              {mobileTocOpen ? 'expand_less' : 'expand_more'}
            </span>
          </button>
          {mobileTocOpen && (
            <nav className="px-4 pb-3 border-t border-slate-100 flex flex-col gap-1 pt-2">
              {POLICY_SECTIONS.map((s) => (
                <a
                  key={s.id}
                  href={`#${s.id}`}
                  onClick={(e) => {
                    e.preventDefault();
                    scrollToSection(s.id);
                  }}
                  className="py-1.5 px-2 rounded-lg text-xs font-semibold text-[#134252] hover:bg-[#F8FAFC]"
                >
                  {s.num}. {s.title}
                </a>
              ))}
            </nav>
          )}
        </div>

        {/* Content Grid: Sticky Desktop TOC + Reading Card */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
          {/* Desktop Sticky TOC */}
          <aside className="hidden md:block md:col-span-4 lg:col-span-3 sticky top-24 bg-white rounded-3xl border border-[#134252]/12 p-5 shadow-xs">
            <h2 className="font-heading font-extrabold text-xs uppercase tracking-wider text-[#134252] mb-3 flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[17px] text-[#28B49E]">list_alt</span>
              <span>Table of Contents</span>
            </h2>
            <nav className="flex flex-col gap-1">
              {POLICY_SECTIONS.map((s) => (
                <a
                  key={s.id}
                  href={`#${s.id}`}
                  onClick={(e) => {
                    e.preventDefault();
                    scrollToSection(s.id);
                  }}
                  className="px-3 py-2 rounded-xl text-xs font-semibold text-[#134252]/80 hover:text-[#134252] hover:bg-[#F8FAFC] hover:border-l-2 hover:border-[#28B49E] transition-all"
                >
                  {s.num}. {s.title}
                </a>
              ))}
            </nav>
          </aside>

          {/* Main Reading Card */}
          <article className="md:col-span-8 lg:col-span-9 bg-white rounded-3xl border border-[#134252]/12 p-6 sm:p-10 shadow-xs flex flex-col gap-8 text-sm text-slate-600 leading-relaxed">
            <section id="info-we-collect" className="scroll-mt-28">
              <h2 className="font-heading font-extrabold text-xl text-[#134252] flex items-center gap-2 mb-3">
                <span className="w-7 h-7 rounded-lg bg-[#28B49E]/15 text-[#28B49E] text-xs font-extrabold flex items-center justify-center">
                  1
                </span>
                <span>Information We Collect</span>
              </h2>
              <p className="mb-3">
                To operate a trusted peer-to-peer and multi-vendor rental marketplace, we collect only the information necessary to verify accounts, route deliveries, and protect gear owners and renters:
              </p>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  <strong className="text-[#134252]">Account &amp; Google OAuth Details:</strong> Your name, email address, and profile avatar provided when you sign up or continue with Google.
                </li>
                <li>
                  <strong className="text-[#134252]">KYC Verification Information:</strong> Government ID metadata (such as masked Aadhaar digits) and verification photos submitted to establish identity trust.
                </li>
                <li>
                  <strong className="text-[#134252]">Delivery Addresses &amp; GPS Pins:</strong> Saved street addresses, flat/landmark notes, and latitude/longitude coordinates selected in the Rentables Map Picker.
                </li>
                <li>
                  <strong className="text-[#134252]">Product Listings:</strong> Gear photos, descriptions, pricing, condition notes, and pickup locations submitted via List a Product.
                </li>
                <li>
                  <strong className="text-[#134252]">Order Payment Records:</strong> Transaction references, UPI payment confirmation IDs, and Cash on Delivery (COD) settlement records.
                </li>
              </ul>
            </section>

            <hr className="border-slate-100" />

            <section id="how-we-use-data" className="scroll-mt-28">
              <h2 className="font-heading font-extrabold text-xl text-[#134252] flex items-center gap-2 mb-3">
                <span className="w-7 h-7 rounded-lg bg-[#28B49E]/15 text-[#28B49E] text-xs font-extrabold flex items-center justify-center">
                  2
                </span>
                <span>How We Use Your Data</span>
              </h2>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  <strong className="text-[#134252]">Identity &amp; KYC Fraud Prevention:</strong> Confirming authentic users before enabling high-value rentals and owner payouts.
                </li>
                <li>
                  <strong className="text-[#134252]">Doorstep Delivery Routing:</strong> Calculating delivery distance, courier ETAs, and navigating to your exact delivery pin.
                </li>
                <li>
                  <strong className="text-[#134252]">Order Processing &amp; Moderation:</strong> Reviewing newly submitted listings for quality and managing 50/50 split rental bookings.
                </li>
                <li>
                  <strong className="text-[#134252]">Customer Support:</strong> Resolving support tickets, damage disputes, and security deposit questions.
                </li>
              </ul>
            </section>

            <hr className="border-slate-100" />

            <section id="kyc-payment-security" className="scroll-mt-28">
              <h2 className="font-heading font-extrabold text-xl text-[#134252] flex items-center gap-2 mb-3">
                <span className="w-7 h-7 rounded-lg bg-[#28B49E]/15 text-[#28B49E] text-xs font-extrabold flex items-center justify-center">
                  3
                </span>
                <span>KYC &amp; Payment Security</span>
              </h2>
              <div className="p-4 rounded-2xl bg-[#F8FAFC] border border-[#28B49E]/30 space-y-2">
                <p>
                  <strong className="text-[#134252]">Strict Row Level Security (RLS):</strong> All KYC verification records and private user addresses are protected with database-level RLS policies. Your KYC documents and ID numbers are <strong>never shown publicly</strong> to other marketplace users.
                </p>
                <p>
                  <strong className="text-[#134252]">Zero Credential Storage:</strong> Rentables <strong>never stores your UPI PIN, netbanking credentials, or banking passwords</strong>. Payment records only retain order status and transaction reference IDs.
                </p>
              </div>
            </section>

            <hr className="border-slate-100" />

            <section id="data-sharing" className="scroll-mt-28">
              <h2 className="font-heading font-extrabold text-xl text-[#134252] flex items-center gap-2 mb-3">
                <span className="w-7 h-7 rounded-lg bg-[#28B49E]/15 text-[#28B49E] text-xs font-extrabold flex items-center justify-center">
                  4
                </span>
                <span>Data Sharing</span>
              </h2>
              <p>
                We do not sell your personal data. We share your delivery pin, flat/landmark instructions, and contact phone number <strong>only</strong> with the assigned courier partner or verified merchant/owner strictly to complete an active delivery, pickup, or rental handover.
              </p>
            </section>

            <hr className="border-slate-100" />

            <section id="rights-deletion" className="scroll-mt-28">
              <h2 className="font-heading font-extrabold text-xl text-[#134252] flex items-center gap-2 mb-3">
                <span className="w-7 h-7 rounded-lg bg-[#28B49E]/15 text-[#28B49E] text-xs font-extrabold flex items-center justify-center">
                  5
                </span>
                <span>Your Rights &amp; Data Deletion</span>
              </h2>
              <p className="mb-2">
                You may update your saved delivery addresses, edit or remove your gear listings, or request full deletion of your account and KYC verification records at any time (subject to resolving any active open rentals).
              </p>
              <p>
                To request an account or KYC data export or deletion, contact our privacy team via email or submit a request on our Customer Service page.
              </p>
            </section>

            <hr className="border-slate-100" />

            <section id="privacy-contact" className="scroll-mt-28">
              <h2 className="font-heading font-extrabold text-xl text-[#134252] flex items-center gap-2 mb-3">
                <span className="w-7 h-7 rounded-lg bg-[#28B49E]/15 text-[#28B49E] text-xs font-extrabold flex items-center justify-center">
                  6
                </span>
                <span>Contact for Privacy Inquiries</span>
              </h2>
              <p className="mb-4">
                If you have questions about this Privacy Policy or want to exercise your data rights, reach out directly:
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <a
                  href="mailto:suhankh5498@gmail.com"
                  className="px-4 py-2.5 rounded-xl bg-[#134252] hover:bg-[#195367] text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors"
                >
                  <span className="material-symbols-outlined text-[16px]">mail</span>
                  <span>suhankh5498@gmail.com</span>
                </a>
                <a
                  href="mailto:elonmusk786k@gmail.com"
                  className="px-4 py-2.5 rounded-xl bg-[#F8FAFC] hover:bg-slate-100 border border-slate-200 text-[#134252] text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors"
                >
                  <span className="material-symbols-outlined text-[16px] text-[#28B49E]">mail</span>
                  <span>elonmusk786k@gmail.com</span>
                </a>
                <Link
                  to="/customer-service"
                  className="px-4 py-2.5 rounded-xl bg-[#28B49E] hover:bg-[#219986] text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors"
                >
                  <span className="material-symbols-outlined text-[16px]">support_agent</span>
                  <span>Open Customer Service →</span>
                </Link>
              </div>
            </section>
          </article>
        </div>
      </div>
    </main>
  );
}
