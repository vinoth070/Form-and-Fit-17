import { CheckCircle2, HelpCircle, MessageSquare } from 'lucide-react';
import { useEffect, useState } from 'react';
import { WhatsAppGlyph } from '../components/Header';
import { useStore } from '../context/StoreContext';
import { fetchMySupportTickets, submitSupportTicket } from '../lib/firestoreService';
import {
  buildWhatsAppLink,
  formatDateTime,
  isValidEmail,
  isValidIndianPhone,
} from '../lib/format';
import type { SupportTicketCategory, SupportTicketRecord } from '../types/commerce';

const CATEGORIES: Array<{ value: SupportTicketCategory; label: string }> = [
  { value: 'order', label: 'Order-related issue' },
  { value: 'payment', label: 'Payment / UPI verification issue' },
  { value: 'delivery', label: 'Delivery / tracking issue' },
  { value: 'product', label: 'Product / sizing question' },
  { value: 'return', label: 'Return / exchange question' },
  { value: 'website', label: 'Website issue' },
  { value: 'other', label: 'Other' },
];

export function HelpPage() {
  const { user, profile, settings } = useStore();
  const [form, setForm] = useState({
    customerName: '',
    email: '',
    phone: '',
    orderNumber: '',
    category: 'order' as SupportTicketCategory,
    subject: '',
    message: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedId, setSubmittedId] = useState<string | null>(null);
  const [myTickets, setMyTickets] = useState<SupportTicketRecord[]>([]);

  useEffect(() => {
    document.title = 'Help & Support — FORM & FIT';
  }, []);

  useEffect(() => {
    if (!user) return;
    setForm((prev) => ({
      ...prev,
      customerName: prev.customerName || profile?.fullName || user.displayName || '',
      email: prev.email || profile?.email || user.email || '',
      phone: prev.phone || profile?.phone || '',
    }));
    fetchMySupportTickets(user.uid)
      .then(setMyTickets)
      .catch(() => {});
  }, [user, profile]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (form.customerName.trim().length < 2) return setError('Please enter your full name.');
    if (!isValidEmail(form.email)) return setError('Please enter a valid email address.');
    if (!isValidIndianPhone(form.phone)) return setError('Please enter a valid 10-digit mobile number.');
    if (form.subject.trim().length < 3) return setError('Please enter a short subject.');
    if (form.message.trim().length < 5) return setError('Please provide details about your query.');

    setSubmitting(true);
    try {
      const ticketId = await submitSupportTicket({
        ...form,
        customerId: user?.uid || null,
      });
      setSubmittedId(ticketId);
      setForm((prev) => ({ ...prev, orderNumber: '', subject: '', message: '' }));
      if (user) {
        fetchMySupportTickets(user.uid)
          .then(setMyTickets)
          .catch(() => {});
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit your query. Please retry.');
    } finally {
      setSubmitting(false);
    }
  };

  const inputCls =
    'mt-1.5 h-11 w-full border border-[rgba(243,237,226,0.2)] bg-[#141418] px-3.5 text-[13.5px] text-[#f3ede2] outline-none focus:border-[#d8c39a]';

  return (
    <div className="min-h-[75vh] bg-[#080809] px-6 py-12 sm:px-10 lg:px-14">
      <div className="mx-auto max-w-[1040px]">
        <p className="m-0 inline-flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.22em] text-[#d8c39a]">
          <HelpCircle size={14} />
          <span>Customer Care</span>
        </p>
        <h1 className="mt-2 font-display text-[clamp(2.2rem,4vw,3.4rem)] font-normal text-[#f3ede2]">
          Help &amp; Support
        </h1>
        <p className="mt-2 max-w-[60ch] text-[14px] leading-relaxed text-[#a69e90]">
          Have a question about an order, UPI verification, sizing, or returns? Send a query
          directly to our store team. Signed-in customers can track reply status below.
        </p>

        <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-[1.2fr_0.8fr]">
          <form
            onSubmit={handleSubmit}
            className="space-y-4 border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-6 sm:p-7"
          >
            <h2 className="m-0 font-display text-[24px] font-normal text-[#f3ede2]">
              Submit a Query
            </h2>

            {submittedId && (
              <div className="flex items-start gap-2.5 border border-emerald-500/40 bg-emerald-500/12 p-4 text-[13px] text-emerald-200">
                <CheckCircle2 size={16} className="mt-0.5 shrink-0" />
                <div>
                  <p className="m-0 font-semibold">Your support request has been received.</p>
                  <p className="m-0 mt-0.5 text-[12px]">Reference ID: {submittedId}</p>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">Full Name *</label>
                <input required value={form.customerName} onChange={(e) => setForm({ ...form, customerName: e.target.value })} className={inputCls} />
              </div>
              <div>
                <label className="text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">Email Address *</label>
                <input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className={inputCls} />
              </div>
              <div>
                <label className="text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">Mobile Number *</label>
                <input required type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className={inputCls} />
              </div>
              <div>
                <label className="text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">Order ID (Optional)</label>
                <input placeholder="FF-2026-XXXXXX" value={form.orderNumber} onChange={(e) => setForm({ ...form, orderNumber: e.target.value })} className={inputCls} />
              </div>
            </div>

            <div>
              <label className="text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">Query Category *</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value as SupportTicketCategory })}
                className={inputCls}
              >
                {CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">Subject *</label>
              <input required value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} className={inputCls} />
            </div>

            <div>
              <label className="text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">Message *</label>
              <textarea
                required
                rows={4}
                value={form.message}
                onChange={(e) => setForm({ ...form, message: e.target.value })}
                className="mt-1.5 w-full border border-[rgba(243,237,226,0.2)] bg-[#141418] p-3.5 text-[13.5px] text-[#f3ede2] outline-none focus:border-[#d8c39a]"
              />
            </div>

            {error && (
              <p role="alert" className="m-0 border border-rose-500/40 bg-rose-500/12 px-3.5 py-2.5 text-[12.5px] text-rose-200">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="btn-champagne inline-flex h-11 cursor-pointer items-center justify-center px-8 text-[12px] font-semibold uppercase tracking-[0.14em] disabled:opacity-50"
            >
              {submitting ? 'Submitting...' : 'Send Support Request'}
            </button>
          </form>

          <aside className="space-y-4">
            <div className="border border-[rgba(37,211,102,0.35)] bg-[#0f0f11] p-6">
              <p className="m-0 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#25D366]">
                Instant Assistance
              </p>
              <h3 className="m-0 mt-1 font-display text-[22px] font-normal text-[#f3ede2]">
                Chat on WhatsApp
              </h3>
              <p className="m-0 mt-2 text-[12.5px] leading-relaxed text-[#a69e90]">
                Need quick help with sizing, alterations, order tracking, or payment verification?
                Message our Tiruppur store team directly.
              </p>
              <a
                href={buildWhatsAppLink(
                  settings.whatsappNumber,
                  'Hello FORM & FIT, I need assistance with an order / product enquiry.'
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-whatsapp mt-4 inline-flex h-11 w-full items-center justify-center gap-2 text-[11.5px] font-semibold uppercase tracking-[0.12em] no-underline"
              >
                <WhatsAppGlyph size={16} />
                <span>Contact on WhatsApp</span>
              </a>
            </div>

            <div className="border border-[rgba(216,195,154,0.28)] bg-[#0f0f11] p-6">
              <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#d8c39a]">
                <MessageSquare size={14} />
                <span>Your Recent Queries</span>
              </div>
              {!user ? (
                <p className="mt-3 text-[13px] leading-relaxed text-[#a69e90]">
                  Sign in via My Account to track the status and store replies for your submitted queries.
                </p>
              ) : myTickets.length === 0 ? (
                <p className="mt-3 text-[13px] text-[#a69e90]">You have not submitted any queries yet.</p>
              ) : (
                <div className="mt-4 space-y-3">
                  {myTickets.map((t) => (
                    <div key={t.id} className="border border-[rgba(243,237,226,0.1)] bg-[#141418] p-3.5 text-[12.5px]">
                      <div className="flex items-start justify-between gap-2">
                        <p className="m-0 font-semibold text-[#f3ede2]">{t.subject}</p>
                        <span className="shrink-0 border border-[#d8c39a]/35 px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-[0.1em] text-[#d8c39a]">
                          {t.status.replace('_', ' ')}
                        </span>
                      </div>
                      <p className="m-0 mt-1 text-[11px] text-[#7f786b]">
                        {t.category} · {formatDateTime(t.createdAt)}
                      </p>
                      {t.adminReply && (
                        <p className="m-0 mt-2.5 border-l-2 border-[#d8c39a] bg-[#0c0c0f] px-3 py-2 text-[#d4cec3]">
                          <strong className="text-[#d8c39a]">Store reply:</strong> {t.adminReply}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
