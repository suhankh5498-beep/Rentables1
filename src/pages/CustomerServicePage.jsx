import React, { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { useRentables } from '../context/RentablesContext';

const SUPPORT_EMAILS = [
  { email: 'suhankh5498@gmail.com', label: 'Primary Admin & Escalations' },
  { email: 'elonmusk786k@gmail.com', label: 'Customer Care Desk' }
];

const SUPPORT_PHONES = [
  { display: '+91 9711613903', tel: '+919711613903', label: 'Support Line 1' },
  { display: '+91 9917008581', tel: '+919917008581', label: 'Support Line 2' }
];

const TICKET_TOPICS = [
  'KYC Verification',
  'Listing a Product',
  'UPI / COD Payment',
  'Delivery & Orders',
  'Other'
];

const FAQ_ITEMS = [
  {
    q: 'How does KYC verification work on Rentables?',
    a: 'You can verify your identity on the Aadhaar KYC page. Once verified, you receive a Verified badge on your profile and faster approval for high-value gear rentals.'
  },
  {
    q: 'How do I list a product and when does it go live?',
    a: 'Click "List a Product" in the top bar or visit /list-product, upload 1–4 photos, set your daily rent and pickup location, and submit. An Admin reviews your request and approves it before it appears on the Homepage.'
  },
  {
    q: 'How do UPI and Cash on Delivery (50/50) payments work?',
    a: 'You pay 50% upfront via UPI/card to lock your rental slot, and the remaining 50% upon delivery or pickup inspection.'
  },
  {
    q: 'How are delivery, pickup pins, and returns handled?',
    a: 'Your selected GPS delivery pin from the top navbar is attached to every order so couriers and owners can navigate directly to your location. Returns are verified with pre- and post-rental condition checks.'
  },
  {
    q: 'When is my refundable security deposit returned?',
    a: 'If a listing requires a security deposit, it is refunded automatically after the gear is returned in its baseline condition.'
  }
];

export default function CustomerServicePage() {
  const { user: authUser, profile } = useAuth();
  const { showToast } = useRentables();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [topic, setTopic] = useState('KYC Verification');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submittedTicket, setSubmittedTicket] = useState(null);
  const [myTickets, setMyTickets] = useState([]);
  const [openFaqIdx, setOpenFaqIdx] = useState(0);

  useEffect(() => {
    if (authUser) {
      setName((prev) =>
        prev ||
        profile?.full_name ||
        authUser.user_metadata?.full_name ||
        authUser.user_metadata?.name ||
        authUser.email?.split('@')[0] ||
        ''
      );
      setEmail((prev) => prev || authUser.email || '');
    }
  }, [authUser, profile]);

  const loadMyTickets = useCallback(async () => {
    if (!authUser?.id) {
      setMyTickets([]);
      return;
    }
    try {
      const { data, error } = await supabase
        .from('support_tickets')
        .select('*')
        .eq('user_id', authUser.id)
        .order('created_at', { ascending: false })
        .limit(5);
      if (!error && Array.isArray(data)) {
        setMyTickets(data);
      }
    } catch {
      // Non-fatal if table not migrated yet
    }
  }, [authUser?.id]);

  useEffect(() => {
    void loadMyTickets();
  }, [loadMyTickets]);

  const handleCopy = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast('Copied to clipboard!', 'success');
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      showToast('Copied to clipboard!', 'success');
    }
  };

  const handleTicketSubmit = async (e) => {
    e.preventDefault();
    setSubmitError('');
    if (!name.trim() || !email.trim() || !message.trim()) {
      setSubmitError('Please fill in your Name, Email, and Message.');
      return;
    }

    setSubmitting(true);
    try {
      const { data, error } = await supabase
        .from('support_tickets')
        .insert({
          user_id: authUser?.id || null,
          name: name.trim(),
          email: email.trim(),
          topic,
          message: message.trim(),
          status: 'open'
        })
        .select('*')
        .single();

      if (error) {
        throw new Error(error.message || 'Unable to submit support ticket.');
      }

      setSubmittedTicket(data);
      setMessage('');
      showToast('Support ticket submitted!', 'success');
      void loadMyTickets();
    } catch (err) {
      setSubmitError(err?.message || 'Unable to submit support ticket right now.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#F8FAFC] py-8 px-3 sm:px-6 flex-1">
      <div className="max-w-5xl mx-auto flex flex-col gap-7">
        {/* Hero Header */}
        <section className="bg-gradient-to-r from-[#134252] via-[#175567] to-[#1D6A80] text-white rounded-3xl p-6 sm:p-8 shadow-md">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#28B49E]/25 text-[#8CD843] text-[10px] font-extrabold uppercase tracking-wider mb-3">
            <span className="material-symbols-outlined text-[15px]">support_agent</span>
            <span>Rentables Help Desk</span>
          </div>
          <h1 className="font-heading font-extrabold text-2xl sm:text-4xl tracking-tight">
            Customer Service &amp; Support
          </h1>
          <p className="text-xs sm:text-sm text-white/80 mt-2 max-w-2xl">
            Need help with Aadhaar KYC, product listings, UPI/COD payments, or delivery? Reach us directly by phone or email, or open a support ticket below.
          </p>
          <div className="mt-4 inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/10 border border-white/15 text-xs font-bold text-[#F4A255]">
            <span className="material-symbols-outlined text-[16px]">schedule</span>
            <span>Support Hours: Mon – Sun, 9:00 AM – 9:00 PM IST</span>
          </div>
        </section>

        {/* 1. Direct Contact Cards */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Email Support Card */}
          <div className="bg-white rounded-3xl border border-[#134252]/12 p-6 shadow-xs flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-[#28B49E]/15 text-[#28B49E] flex items-center justify-center">
                <span className="material-symbols-outlined text-[24px]">mail</span>
              </div>
              <div>
                <h2 className="font-heading font-extrabold text-lg text-[#134252]">
                  Email Support
                </h2>
                <p className="text-xs text-slate-500">
                  Direct inbox for orders, KYC &amp; listing approvals
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-3">
              {SUPPORT_EMAILS.map((item) => (
                <div
                  key={item.email}
                  className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-slate-200 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      {item.label}
                    </span>
                    <a
                      href={`mailto:${item.email}`}
                      className="font-heading font-bold text-sm text-[#134252] hover:text-[#28B49E] truncate block mt-0.5"
                    >
                      {item.email}
                    </a>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopy(item.email)}
                    className="px-3 py-1.5 rounded-xl bg-white hover:bg-[#134252] text-[#134252] hover:text-white border border-slate-200 text-xs font-extrabold inline-flex items-center gap-1 transition-colors shrink-0"
                  >
                    <span className="material-symbols-outlined text-[15px]">content_copy</span>
                    <span>Copy</span>
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Phone Support Card */}
          <div className="bg-white rounded-3xl border border-[#134252]/12 p-6 shadow-xs flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-[#F4A255]/20 text-[#9A5B13] flex items-center justify-center">
                <span className="material-symbols-outlined text-[24px]">call</span>
              </div>
              <div>
                <h2 className="font-heading font-extrabold text-lg text-[#134252]">
                  Phone Support
                </h2>
                <p className="text-xs text-slate-500">
                  Mon – Sun, 9:00 AM – 9:00 PM IST
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-3">
              {SUPPORT_PHONES.map((item) => (
                <div
                  key={item.tel}
                  className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-slate-200 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      {item.label}
                    </span>
                    <a
                      href={`tel:${item.tel}`}
                      className="font-heading font-bold text-sm text-[#134252] hover:text-[#28B49E] block mt-0.5"
                    >
                      {item.display}
                    </a>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopy(item.display)}
                    className="px-3 py-1.5 rounded-xl bg-white hover:bg-[#134252] text-[#134252] hover:text-white border border-slate-200 text-xs font-extrabold inline-flex items-center gap-1 transition-colors shrink-0"
                  >
                    <span className="material-symbols-outlined text-[15px]">content_copy</span>
                    <span>Copy</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 2. Support Ticket Form + 3. Quick FAQ Accordion */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Support Ticket Form */}
          <div className="lg:col-span-7 bg-white rounded-3xl border border-[#134252]/12 p-6 sm:p-7 shadow-xs">
            <h2 className="font-heading font-extrabold text-xl text-[#134252]">
              Submit a Support Ticket
            </h2>
            <p className="text-xs text-slate-500 mt-1 mb-5">
              Our team responds quickly during support hours (Mon – Sun, 9:00 AM – 9:00 PM IST).
            </p>

            {submittedTicket && (
              <div className="mb-5 p-4 rounded-2xl bg-[#28B49E]/12 border border-[#28B49E]/35 text-xs text-[#134252] flex flex-col gap-2">
                <div className="flex items-center gap-2 font-extrabold text-sm text-[#0F766E]">
                  <span className="material-symbols-outlined text-[20px]">check_circle</span>
                  <span>Ticket Submitted Successfully!</span>
                </div>
                <p>
                  Reference ID:{' '}
                  <strong className="font-mono bg-white px-2 py-0.5 rounded border border-slate-200">
                    #{submittedTicket.id.slice(0, 8).toUpperCase()}
                  </strong>{' '}
                  <span className="text-slate-500">({submittedTicket.id})</span>
                </p>
                <div className="pt-1">
                  <a
                    href={`mailto:suhankh5498@gmail.com?subject=${encodeURIComponent(
                      `[Rentables Support #${submittedTicket.id.slice(0, 8).toUpperCase()}] ${
                        submittedTicket.topic
                      }`
                    )}`}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#134252] text-white font-extrabold text-xs"
                  >
                    <span className="material-symbols-outlined text-[15px]">mail</span>
                    <span>Email Us Directly</span>
                  </a>
                </div>
              </div>
            )}

            {submitError && (
              <div className="mb-4 p-3.5 rounded-2xl bg-[#E2664B]/12 border border-[#E2664B]/30 text-xs font-bold text-[#9F2D18] flex items-center justify-between gap-3">
                <span>{submitError}</span>
                <a
                  href={`mailto:suhankh5498@gmail.com?subject=${encodeURIComponent(
                    `[Rentables Support] ${topic}`
                  )}&body=${encodeURIComponent(message)}`}
                  className="px-3 py-1.5 rounded-lg bg-[#134252] text-white text-[11px] font-extrabold shrink-0"
                >
                  Email Us Directly
                </a>
              </div>
            )}

            <form onSubmit={handleTicketSubmit} className="flex flex-col gap-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-extrabold text-[#134252] uppercase text-[10px] tracking-wider mb-1.5">
                    Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your full name"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-sm text-[#134252] focus:outline-none focus:border-[#28B49E]"
                  />
                </div>
                <div>
                  <label className="block font-extrabold text-[#134252] uppercase text-[10px] tracking-wider mb-1.5">
                    Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-sm text-[#134252] focus:outline-none focus:border-[#28B49E]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-extrabold text-[#134252] uppercase text-[10px] tracking-wider mb-1.5">
                  Topic *
                </label>
                <select
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-sm font-semibold text-[#134252] focus:outline-none focus:border-[#28B49E]"
                >
                  {TICKET_TOPICS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-extrabold text-[#134252] uppercase text-[10px] tracking-wider mb-1.5">
                  Message *
                </label>
                <textarea
                  rows={4}
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Describe your question, order ID, or listing issue..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-sm text-[#134252] focus:outline-none focus:border-[#28B49E]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-3 rounded-xl bg-[#28B49E] hover:bg-[#219986] text-white font-extrabold text-xs sm:text-sm transition-colors disabled:opacity-60"
                >
                  {submitting ? 'Submitting Ticket...' : 'Submit Support Ticket'}
                </button>
                <a
                  href={`mailto:suhankh5498@gmail.com?subject=${encodeURIComponent(
                    `[Rentables Support] ${topic}`
                  )}`}
                  className="px-4 py-3 rounded-xl bg-[#F8FAFC] hover:bg-slate-100 border border-slate-200 text-[#134252] font-bold text-xs"
                >
                  Email Us Directly
                </a>
              </div>
            </form>

            {myTickets.length > 0 && (
              <div className="mt-6 pt-5 border-t border-slate-100">
                <h3 className="font-heading font-extrabold text-sm text-[#134252] mb-3">
                  Your Recent Tickets
                </h3>
                <div className="flex flex-col gap-2">
                  {myTickets.map((t) => (
                    <div
                      key={t.id}
                      className="p-3 rounded-xl bg-[#F8FAFC] border border-slate-200 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-extrabold text-[#134252]">
                          #{t.id.slice(0, 8).toUpperCase()} • {t.topic}
                        </span>
                        <p className="text-slate-500 truncate mt-0.5">{t.message}</p>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-[#F4A255]/25 text-[#9A5B13] text-[10px] font-extrabold uppercase shrink-0">
                        {t.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Quick FAQ Accordion */}
          <div className="lg:col-span-5 bg-white rounded-3xl border border-[#134252]/12 p-6 sm:p-7 shadow-xs">
            <h2 className="font-heading font-extrabold text-xl text-[#134252] mb-1">
              Quick Answers (FAQ)
            </h2>
            <p className="text-xs text-slate-500 mb-4">
              Instant answers to the most common Rentables questions.
            </p>

            <div className="flex flex-col gap-2.5">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaqIdx === idx;
                return (
                  <div
                    key={item.q}
                    className="rounded-2xl border border-slate-200 bg-[#F8FAFC] overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaqIdx(isOpen ? -1 : idx)}
                      className="w-full px-4 py-3.5 text-left flex items-center justify-between gap-2 text-xs sm:text-sm font-bold text-[#134252]"
                    >
                      <span>{item.q}</span>
                      <span className="material-symbols-outlined text-[18px] text-[#28B49E] shrink-0">
                        {isOpen ? 'expand_less' : 'expand_more'}
                      </span>
                    </button>
                    {isOpen && (
                      <div className="px-4 pb-3.5 text-xs text-slate-600 leading-relaxed border-t border-slate-200/60 pt-2.5">
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
