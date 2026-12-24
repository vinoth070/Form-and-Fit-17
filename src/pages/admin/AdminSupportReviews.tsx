import { Eye, EyeOff, Flag, MessageSquare, Reply, Send, Star, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useStore } from '../../context/StoreContext';
import {
  deleteReviewAdmin,
  fetchAllReviewsAdmin,
  fetchAllSupportTicketsAdmin,
  moderateReviewAdmin,
  replyToReviewAdmin,
  updateSupportTicketAdmin,
} from '../../lib/firestoreService';
import { formatDateTime } from '../../lib/format';
import {
  MAX_REVIEW_REPLY_LENGTH,
  REVIEW_QUICK_REPLIES,
  validateReviewReplyText,
} from '../../lib/reviewHelpers';
import type { ProductReviewRecord, SupportTicketRecord, SupportTicketStatus } from '../../types/commerce';

export function AdminSupportInboxPage() {
  const { canManageOrders } = useStore();
  const [tickets, setTickets] = useState<SupportTicketRecord[]>([]);
  const [statusFilter, setStatusFilter] = useState<'all' | SupportTicketStatus>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [reply, setReply] = useState('');
  const [internalNote, setInternalNote] = useState('');
  const [nextStatus, setNextStatus] = useState<SupportTicketStatus>('in_progress');
  const [notice, setNotice] = useState<string | null>(null);

  const load = async () => {
    setTickets(await fetchAllSupportTicketsAdmin());
  };

  useEffect(() => {
    if (canManageOrders) load().catch(() => {});
  }, [canManageOrders]);

  if (!canManageOrders) {
    return <p className="text-[14px] text-rose-200">Order Manager or Admin permission required to view Support Inbox.</p>;
  }

  const filtered = tickets.filter((t) => statusFilter === 'all' || t.status === statusFilter);
  const active = tickets.find((t) => t.id === selectedId) || null;

  return (
    <div className="space-y-6">
      <div className="border-b border-[rgba(243,237,226,0.12)] pb-5">
        <p className="m-0 inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.2em] text-[#d8c39a]">
          <MessageSquare size={14} />
          <span>Customer Queries</span>
        </p>
        <h1 className="mt-1 font-display text-[34px] font-normal text-[#f3ede2]">Support Inbox</h1>
      </div>

      <div className="flex flex-wrap gap-2">
        {(['all', 'open', 'in_progress', 'resolved', 'closed'] as const).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setStatusFilter(s)}
            className={`h-9 cursor-pointer border px-3.5 text-[11px] uppercase tracking-[0.12em] ${
              statusFilter === s ? 'border-[#d8c39a] bg-[#d8c39a] text-[#0b0b0c]' : 'border-[rgba(243,237,226,0.18)] text-[#d4cec3]'
            }`}
          >
            {s.replace('_', ' ')}
          </button>
        ))}
      </div>

      {notice && <p className="m-0 border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-[13px] text-emerald-200">{notice}</p>}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[0.9fr_1.1fr]">
        <div className="space-y-2.5">
          {filtered.length === 0 ? (
            <p className="text-[14px] text-[#a69e90]">No support queries in this view.</p>
          ) : (
            filtered.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setSelectedId(t.id);
                  setReply(t.adminReply || '');
                  setInternalNote(t.internalNote || '');
                  setNextStatus(t.status);
                  setNotice(null);
                }}
                className={`block w-full cursor-pointer border p-4 text-left ${
                  selectedId === t.id
                    ? 'border-[#d8c39a] bg-[rgba(216,195,154,0.08)]'
                    : 'border-[rgba(243,237,226,0.12)] bg-[#0f0f11] hover:border-[#d8c39a]/60'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="m-0 font-semibold text-[#f3ede2]">{t.subject}</p>
                  <span className="shrink-0 border border-[#d8c39a]/35 px-2 py-0.5 text-[9.5px] uppercase text-[#d8c39a]">
                    {t.status.replace('_', ' ')}
                  </span>
                </div>
                <p className="m-0 mt-1 text-[12px] text-[#a69e90]">
                  {t.customerName} · {t.category} {t.orderNumber ? `· ${t.orderNumber}` : ''}
                </p>
              </button>
            ))
          )}
        </div>

        <div className="border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-6">
          {!active ? (
            <p className="text-[13.5px] text-[#a69e90]">Select a customer query to inspect details and reply.</p>
          ) : (
            <div className="space-y-4">
              <div>
                <h2 className="m-0 font-display text-[24px] text-[#f3ede2]">{active.subject}</h2>
                <p className="m-0 mt-1 text-[12px] text-[#a69e90]">
                  {active.customerName} · {active.email} · {active.phone}
                  {active.orderNumber ? ` · Order ${active.orderNumber}` : ''}
                </p>
                <p className="m-0 mt-0.5 text-[11px] text-[#7f786b]">{formatDateTime(active.createdAt)}</p>
              </div>
              <p className="m-0 border border-[rgba(243,237,226,0.1)] bg-[#141418] p-4 text-[13.5px] leading-relaxed text-[#f3ede2]">
                {active.message}
              </p>

              <div className="space-y-3 border-t border-[rgba(243,237,226,0.1)] pt-4">
                <div>
                  <label className="text-[11px] uppercase tracking-[0.12em] text-[#a69e90]">Status</label>
                  <select
                    value={nextStatus}
                    onChange={(e) => setNextStatus(e.target.value as SupportTicketStatus)}
                    className="mt-1 h-10 w-full border border-[rgba(243,237,226,0.2)] bg-[#141418] px-3 text-[13px] text-[#f3ede2]"
                  >
                    <option value="open">Open</option>
                    <option value="in_progress">In Progress</option>
                    <option value="resolved">Resolved</option>
                    <option value="closed">Closed</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11px] uppercase tracking-[0.12em] text-[#a69e90]">Reply Visible to Customer</label>
                  <textarea rows={3} value={reply} onChange={(e) => setReply(e.target.value)} className="mt-1 w-full border border-[rgba(243,237,226,0.2)] bg-[#141418] p-3 text-[13px] text-[#f3ede2]" />
                </div>
                <div>
                  <label className="text-[11px] uppercase tracking-[0.12em] text-[#a69e90]">Internal Note (Staff Only)</label>
                  <textarea rows={2} value={internalNote} onChange={(e) => setInternalNote(e.target.value)} className="mt-1 w-full border border-[rgba(243,237,226,0.2)] bg-[#141418] p-3 text-[13px] text-[#f3ede2]" />
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await updateSupportTicketAdmin({ id: active.id, status: nextStatus, adminReply: reply, internalNote });
                    setNotice('Support query updated.');
                    await load();
                  }}
                  className="btn-champagne inline-flex h-10 cursor-pointer items-center px-6 text-[11px] font-semibold uppercase tracking-[0.12em]"
                >
                  Save Reply &amp; Status
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function AdminReviewsPage() {
  const { canManageCatalogue, isAdminOrOwner, profile, user } = useStore();
  const [reviews, setReviews] = useState<ProductReviewRecord[]>([]);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [openReplyId, setOpenReplyId] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState('');
  const [sendingReplyId, setSendingReplyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const sendingLockRef = useRef(false);

  const load = async () => {
    setReviews(await fetchAllReviewsAdmin());
  };

  useEffect(() => {
    load().catch(() => {});
  }, []);

  const openReplyComposer = (review: ProductReviewRecord) => {
    setError(null);
    setNotice(null);
    if (openReplyId === review.id) {
      setOpenReplyId(null);
      return;
    }
    setOpenReplyId(review.id);
    setReplyDraft(review.adminReply || '');
  };

  const handleSendReply = async (reviewId: string) => {
    if (sendingLockRef.current) return;
    setError(null);
    setNotice(null);

    if (!canManageCatalogue && !isAdminOrOwner) {
      setError('You do not have permission to reply to customer reviews.');
      return;
    }

    const validated = validateReviewReplyText(replyDraft);
    if (!validated.ok) {
      setError(validated.error);
      return;
    }

    sendingLockRef.current = true;
    setSendingReplyId(reviewId);
    try {
      await replyToReviewAdmin(
        reviewId,
        validated.value,
        profile?.fullName || user?.displayName || 'FORM & FIT'
      );
      setOpenReplyId(null);
      setReplyDraft('');
      setNotice('Store-owner reply published and visible on the product reviews panel.');
      await load();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to send reply.';
      if (/permission/i.test(msg)) {
        setError(
          'Reply blocked by live Firestore security rules. Please deploy the updated firestore.rules file from the project root and retry.'
        );
      } else {
        setError(msg);
      }
    } finally {
      sendingLockRef.current = false;
      setSendingReplyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-[rgba(243,237,226,0.12)] pb-5">
        <p className="m-0 inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.2em] text-[#d8c39a]">
          <Star size={14} />
          <span>Moderation</span>
        </p>
        <h1 className="mt-1 font-display text-[34px] font-normal text-[#f3ede2]">Product Reviews</h1>
      </div>

      {notice && (
        <p role="status" className="m-0 border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-[13px] text-emerald-200">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="m-0 border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-[13px] text-rose-200">
          {error}
        </p>
      )}

      {reviews.length === 0 ? (
        <div className="border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-10 text-center text-[14px] text-[#a69e90]">
          No customer reviews submitted yet.
        </div>
      ) : (
        <div className="space-y-3">
          {reviews.map((r) => {
            const isReplyOpen = openReplyId === r.id;
            const isSending = sendingReplyId === r.id;
            return (
              <div key={r.id} className="border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="max-w-2xl flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-[12px]">
                      <span className="font-semibold text-[#d8c39a]">{r.rating} ★</span>
                      <span className="font-medium text-[#f3ede2]">{r.productName}</span>
                      <span className="text-[#a69e90]">by {r.customerName}</span>
                      {r.verifiedPurchase && (
                        <span className="border border-emerald-500/40 px-1.5 py-0.5 text-[9.5px] uppercase text-emerald-300">
                          Verified
                        </span>
                      )}
                      <span className="border border-[rgba(243,237,226,0.2)] px-1.5 py-0.5 text-[9.5px] uppercase text-[#c7c0b3]">
                        {r.status}
                      </span>
                    </div>
                    {r.title && <p className="m-0 mt-2 font-semibold text-[#f3ede2]">{r.title}</p>}
                    <p className="m-0 mt-1 text-[13px] text-[#c7c0b3]">{r.comment}</p>

                    {r.adminReply && !isReplyOpen && (
                      <div className="mt-3 border-l-2 border-[#d8c39a] bg-[#141418] px-3.5 py-2.5 text-[12.5px]">
                        <p className="m-0 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#d8c39a]">
                          Store Reply · {formatDateTime(r.adminRepliedAt)}
                        </p>
                        <p className="m-0 mt-1 text-[#f3ede2]">{r.adminReply}</p>
                      </div>
                    )}
                  </div>

                  {canManageCatalogue && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openReplyComposer(r)}
                        aria-expanded={isReplyOpen}
                        className={`inline-flex cursor-pointer items-center gap-1.5 border px-2.5 py-1.5 text-[10.5px] font-semibold uppercase tracking-[0.1em] transition-colors ${
                          isReplyOpen
                            ? 'border-[#d8c39a] bg-[#d8c39a] text-[#0b0b0c]'
                            : 'border-[rgba(216,195,154,0.4)] bg-transparent text-[#d8c39a] hover:border-[#d8c39a]'
                        }`}
                      >
                        <Reply size={13} />
                        <span>{r.adminReply ? 'Edit Reply' : 'Reply'}</span>
                      </button>
                      <button
                        type="button"
                        title="Show / Restore"
                        onClick={async () => {
                          await moderateReviewAdmin(r.id, 'visible');
                          await load();
                        }}
                        className="cursor-pointer border border-[rgba(243,237,226,0.18)] bg-transparent p-1.5 text-emerald-300"
                      >
                        <Eye size={14} />
                      </button>
                      <button
                        type="button"
                        title="Hide"
                        onClick={async () => {
                          await moderateReviewAdmin(r.id, 'hidden');
                          await load();
                        }}
                        className="cursor-pointer border border-[rgba(243,237,226,0.18)] bg-transparent p-1.5 text-amber-200"
                      >
                        <EyeOff size={14} />
                      </button>
                      <button
                        type="button"
                        title="Flag"
                        onClick={async () => {
                          await moderateReviewAdmin(r.id, 'flagged');
                          await load();
                        }}
                        className="cursor-pointer border border-[rgba(243,237,226,0.18)] bg-transparent p-1.5 text-[#d8c39a]"
                      >
                        <Flag size={14} />
                      </button>
                      {isAdminOrOwner && (
                        pendingDelete === r.id ? (
                          <div className="inline-flex gap-1">
                            <button
                              type="button"
                              onClick={async () => {
                                await deleteReviewAdmin(r.id);
                                setPendingDelete(null);
                                await load();
                              }}
                              className="cursor-pointer border border-rose-400 bg-rose-500/20 px-2 py-1 text-[10px] font-semibold uppercase text-rose-200"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDelete(null)}
                              className="cursor-pointer border border-[rgba(243,237,226,0.2)] bg-transparent px-2 py-1 text-[10px] uppercase text-[#a69e90]"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setPendingDelete(r.id)}
                            className="cursor-pointer border border-[rgba(243,237,226,0.18)] bg-transparent p-1.5 text-[#a69e90] hover:text-rose-300"
                          >
                            <Trash2 size={14} />
                          </button>
                        )
                      )}
                    </div>
                  )}
                </div>

                {/* Compact Popover/Panel for Store-Owner Reply (never permanently open) */}
                {canManageCatalogue && isReplyOpen && (
                  <div className="ff-panel-in mt-4 border border-[rgba(216,195,154,0.35)] bg-[#141418] p-4">
                    <div className="flex items-center justify-between gap-2">
                      <p className="m-0 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#d8c39a]">
                        Reply to {r.customerName}
                      </p>
                      <button
                        type="button"
                        onClick={() => setOpenReplyId(null)}
                        aria-label="Close reply panel"
                        className="cursor-pointer border-0 bg-transparent p-1 text-[#a69e90] hover:text-[#f3ede2]"
                      >
                        <X size={14} />
                      </button>
                    </div>

                    <div className="mt-2.5 flex flex-wrap gap-1.5" role="group" aria-label="Quick reply suggestions">
                      {REVIEW_QUICK_REPLIES.map((suggestion) => (
                        <button
                          key={suggestion}
                          type="button"
                          onClick={() => setReplyDraft(suggestion)}
                          className="cursor-pointer border border-[rgba(243,237,226,0.18)] bg-[#0f0f11] px-2.5 py-1 text-[11px] text-[#e6dfd3] transition-colors hover:border-[#d8c39a] hover:text-[#d8c39a]"
                        >
                          {suggestion}
                        </button>
                      ))}
                    </div>

                    <textarea
                      rows={2}
                      maxLength={MAX_REVIEW_REPLY_LENGTH}
                      value={replyDraft}
                      onChange={(e) => setReplyDraft(e.target.value)}
                      placeholder="Select a quick reply above or write a custom store response..."
                      aria-label="Reply text"
                      className="mt-3 w-full border border-[rgba(243,237,226,0.2)] bg-[#0b0b0d] p-2.5 text-[13px] text-[#f3ede2] placeholder-[#7f786b] outline-none focus:border-[#d8c39a]"
                    />

                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] text-[#7f786b] tabular-nums">
                        {replyDraft.length} / {MAX_REVIEW_REPLY_LENGTH} · Review text before sending
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setOpenReplyId(null)}
                          className="h-8 cursor-pointer border border-[rgba(243,237,226,0.2)] bg-transparent px-3 text-[10.5px] uppercase tracking-[0.1em] text-[#a69e90]"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={isSending || !replyDraft.trim()}
                          onClick={() => handleSendReply(r.id)}
                          className="btn-champagne inline-flex h-8 cursor-pointer items-center gap-1.5 px-4 text-[10.5px] font-semibold uppercase tracking-[0.12em] disabled:opacity-45"
                        >
                          <Send size={12} />
                          <span>{isSending ? 'Sending...' : 'Send'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
