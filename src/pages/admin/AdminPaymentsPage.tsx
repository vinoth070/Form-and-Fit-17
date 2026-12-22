import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useStore } from '../../context/StoreContext';
import {
  fetchAllOrdersAdmin,
  fetchAllPaymentSubmissionsAdmin,
  reviewPaymentSubmission,
} from '../../lib/firestoreService';
import { formatDateTime, formatInr, PAYMENT_STATUS_LABEL, safeTimestampMs } from '../../lib/format';
import type { OrderRecord, PaymentSubmissionRecord } from '../../types/commerce';

export function AdminPaymentsPage() {
  const { canManageOrders } = useStore();
  const [submissions, setSubmissions] = useState<PaymentSubmissionRecord[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const [subs, ords] = await Promise.all([
        fetchAllPaymentSubmissionsAdmin(),
        fetchAllOrdersAdmin(),
      ]);
      subs.sort((a, b) => safeTimestampMs(b.createdAt) - safeTimestampMs(a.createdAt));
      setSubmissions(subs);
      setOrders(ords);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (canManageOrders) load();
    else setLoading(false);
  }, [canManageOrders]);

  const handleReview = async (
    sub: PaymentSubmissionRecord,
    decision: 'verified' | 'rejected' | 'under_review'
  ) => {
    setError(null);
    setNotice(null);
    const order = orders.find((o) => o.id === sub.orderId);
    if (!order) return setError('Associated order not found.');
    if (decision === 'verified' && sub.verificationStatus === 'verified') {
      return setError('This payment reference is already verified.');
    }
    setReviewingId(sub.id);
    try {
      await reviewPaymentSubmission({
        submission: sub,
        order,
        decision,
        note: notes[sub.id] || '',
      });
      setNotice(`Marked UTR ${sub.utrReference} as ${decision}.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to review payment.');
    } finally {
      setReviewingId(null);
    }
  };

  if (!canManageOrders) {
    return <p className="text-[14px] text-rose-200">Your role does not include payment verification permissions.</p>;
  }

  return (
    <div className="space-y-6">
      <div className="border-b border-[rgba(243,237,226,0.12)] pb-5">
        <p className="m-0 text-[11px] uppercase tracking-[0.2em] text-[#d8c39a]">Manual Verification Queue</p>
        <h1 className="mt-1 font-display text-[34px] font-normal text-[#f3ede2]">UPI Payment Submissions</h1>
        <p className="mt-2 text-[13px] text-[#a69e90]">
          Always confirm actual credit inside your bank/merchant UPI app before clicking Verify. Duplicate UTR references and amount mismatches are highlighted automatically.
        </p>
      </div>

      {error && <p className="m-0 border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-[13px] text-rose-200">{error}</p>}
      {notice && <p className="m-0 border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-[13px] text-emerald-200">{notice}</p>}

      {loading ? (
        <p className="text-[14px] text-[#a69e90]">Loading submissions...</p>
      ) : submissions.length === 0 ? (
        <div className="border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-10 text-center text-[14px] text-[#a69e90]">
          No UTR references submitted yet.
        </div>
      ) : (
        <div className="space-y-4">
          {submissions.map((sub) => (
            <div key={sub.id} className="border border-[rgba(243,237,226,0.14)] bg-[#0f0f11] p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="m-0 text-[11px] uppercase tracking-[0.16em] text-[#d8c39a]">
                    {sub.publicOrderNumber} · {formatDateTime(sub.createdAt)}
                  </p>
                  <p className="m-0 mt-1 text-[16px] font-semibold text-[#f3ede2]">
                    UTR: {sub.utrReference}
                  </p>
                  <p className="m-0 mt-1 text-[13px] text-[#c7c0b3] tabular-nums">
                    Expected: {formatInr(sub.expectedAmountInr)} · Submitted: {formatInr(sub.submittedAmountInr)}
                    {sub.payerName ? ` · Payer: ${sub.payerName}` : ''}
                  </p>
                  {(sub.customerName || sub.customerPhone || sub.customerEmail) && (
                    <p className="m-0 mt-1 text-[12px] text-[#a69e90]">
                      Customer: {[sub.customerName, sub.customerPhone, sub.customerEmail].filter(Boolean).join(' · ')}
                    </p>
                  )}
                </div>
                <span className="border border-[rgba(243,237,226,0.2)] px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#f3ede2]">
                  {PAYMENT_STATUS_LABEL[sub.verificationStatus as keyof typeof PAYMENT_STATUS_LABEL] || sub.verificationStatus}
                </span>
              </div>

              {(sub.isDuplicateUtr || sub.amountMismatch) && (
                <div className="mt-3 flex flex-wrap gap-3">
                  {sub.isDuplicateUtr && (
                    <span className="inline-flex items-center gap-1.5 border border-rose-500/50 bg-rose-500/12 px-2.5 py-1 text-[11px] font-semibold text-rose-200">
                      <AlertTriangle size={13} />
                      Duplicate UTR across orders!
                    </span>
                  )}
                  {sub.amountMismatch && (
                    <span className="inline-flex items-center gap-1.5 border border-amber-400/50 bg-amber-400/12 px-2.5 py-1 text-[11px] font-semibold text-amber-200">
                      <AlertTriangle size={13} />
                      Amount mismatch!
                    </span>
                  )}
                </div>
              )}

              <div className="mt-4 flex flex-wrap items-center gap-3">
                <input
                  placeholder="Review note (required if rejecting)"
                  value={notes[sub.id] || ''}
                  onChange={(e) => setNotes({ ...notes, [sub.id]: e.target.value })}
                  className="h-10 min-w-[240px] flex-1 border border-[rgba(243,237,226,0.18)] bg-[#141418] px-3 text-[13px] text-[#f3ede2]"
                />
                <button
                  type="button"
                  disabled={reviewingId === sub.id || sub.verificationStatus === 'verified'}
                  onClick={() => handleReview(sub, 'verified')}
                  className="inline-flex h-10 cursor-pointer items-center gap-1.5 border border-emerald-500/50 bg-emerald-500/15 px-4 text-[11px] font-semibold uppercase tracking-[0.1em] text-emerald-200 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <CheckCircle2 size={14} />
                  <span>{reviewingId === sub.id ? 'Saving...' : sub.verificationStatus === 'verified' ? 'Verified' : 'Verify Paid'}</span>
                </button>
                <button
                  type="button"
                  disabled={reviewingId === sub.id}
                  onClick={() => handleReview(sub, 'rejected')}
                  className="inline-flex h-10 cursor-pointer items-center gap-1.5 border border-rose-500/50 bg-rose-500/15 px-4 text-[11px] font-semibold uppercase tracking-[0.1em] text-rose-200 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <XCircle size={14} />
                  <span>{reviewingId === sub.id ? 'Saving...' : 'Reject'}</span>
                </button>
              </div>
              {sub.reviewedBy && (
                <p className="m-0 mt-3 text-[11.5px] text-[#7f786b]">
                  Last reviewed by {sub.reviewedBy}
                  {sub.reviewedAt ? ` on ${formatDateTime(sub.reviewedAt)}` : ''}
                  {sub.reviewNote ? ` — "${sub.reviewNote}"` : ''}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
