import { CheckCircle2, ChevronRight, MessageSquareText, Star, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import {
  fetchEligibleDeliveredOrderForReview,
  fetchVisibleProductReviews,
  submitProductReview,
  subscribeVisibleProductReviews,
} from '../lib/firestoreService';
import { formatDateTime } from '../lib/format';
import { computeReviewBreakdown, formatReviewerDisplayName } from '../lib/reviewHelpers';
import type { OrderRecord, ProductRecord, ProductReviewRecord } from '../types/commerce';

export type ReviewPanelMode = null | 'ratings' | 'reviews';

const REVIEWS_PAGE_SIZE = 8;

export function ProductReviewsSection({
  product,
  activePanel,
  onChangePanel,
}: {
  product: ProductRecord;
  activePanel?: ReviewPanelMode;
  onChangePanel?: (mode: ReviewPanelMode) => void;
}) {
  const { user, profile } = useStore();
  const [reviews, setReviews] = useState<ProductReviewRecord[]>([]);
  const [eligibleOrder, setEligibleOrder] = useState<OrderRecord | null>(null);
  const [checkingEligibility, setCheckingEligibility] = useState(false);
  const [loading, setLoading] = useState(true);
  const [internalPanel, setInternalPanel] = useState<ReviewPanelMode>(null);
  const [showWriteForm, setShowWriteForm] = useState(false);
  const [visibleCount, setVisibleCount] = useState(REVIEWS_PAGE_SIZE);

  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState('');
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const panel = activePanel !== undefined ? activePanel : internalPanel;
  const setPanel = useCallback(
    (mode: ReviewPanelMode) => {
      if (onChangePanel) onChangePanel(mode);
      else setInternalPanel(mode);
    },
    [onChangePanel]
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setReviews(await fetchVisibleProductReviews(product.id));
    } finally {
      setLoading(false);
    }
  }, [product.id]);

  useEffect(() => {
    setVisibleCount(REVIEWS_PAGE_SIZE);
    setShowWriteForm(false);
    setError(null);
    setNotice(null);
  }, [product.id]);

  useEffect(() => {
    let active = true;
    if (!user) {
      setEligibleOrder(null);
      return;
    }
    setCheckingEligibility(true);
    fetchEligibleDeliveredOrderForReview(user.uid, product.id)
      .then((ord) => {
        if (active) setEligibleOrder(ord);
      })
      .catch(() => {
        if (active) setEligibleOrder(null);
      })
      .finally(() => {
        if (active) setCheckingEligibility(false);
      });
    return () => {
      active = false;
    };
  }, [user, product.id]);

  useEffect(() => {
    setLoading(true);
    const unsub = subscribeVisibleProductReviews(
      product.id,
      (list) => {
        setReviews(list);
        setLoading(false);
      },
      () => {
        void load();
      }
    );
    return () => unsub();
  }, [product.id, load]);

  // Support deep links from Customer Order Page ("#write-review")
  useEffect(() => {
    if (window.location.hash === '#write-review') {
      setPanel('reviews');
      setShowWriteForm(true);
    }
  }, [product.id, setPanel]);

  // Close active modal/drawer on Escape and lock body scroll
  useEffect(() => {
    if (!panel) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPanel(null);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [panel, setPanel]);

  const stats = useMemo(() => computeReviewBreakdown(reviews), [reviews]);
  const visibleReviews = useMemo(
    () => reviews.slice(0, visibleCount),
    [reviews, visibleCount]
  );
  const alreadyReviewed = Boolean(user && reviews.some((r) => r.customerId === user.uid));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!user) {
      setError('Please sign in to submit a review.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await submitProductReview({
        product,
        orderId: eligibleOrder?.id || null,
        rating,
        title,
        comment,
        customerName: formatReviewerDisplayName(
          profile?.fullName || user?.displayName || user?.email?.split('@')[0] || 'Customer'
        ),
      });
      setTitle('');
      setComment('');
      setRating(5);
      setNotice(
        res.verifiedPurchase
          ? 'Thank you! Your verified review has been published.'
          : 'Thank you! Your review has been published.'
      );
      setShowWriteForm(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit review.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      id="ratings-reviews"
      className="mt-14 border-t border-[rgba(243,237,226,0.12)] pt-10"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] px-5 py-4 sm:px-6">
        <div className="min-w-0">
          <p className="m-0 text-[10.5px] font-medium uppercase tracking-[0.2em] text-[#d8c39a]">
            Customer Feedback
          </p>
          <h2 className="m-0 mt-0.5 font-display text-[26px] font-normal text-[#f3ede2]">
            Ratings &amp; Reviews
          </h2>
        </div>

        {/* Two Separate Compact Interactive Triggers (No full dump on initial PDP view) */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setPanel('ratings')}
            aria-label="Open ratings breakdown"
            className="inline-flex h-11 cursor-pointer items-center gap-2.5 border border-[rgba(216,195,154,0.34)] bg-[#141418] px-4 text-left text-[12.5px] text-[#f3ede2] transition-colors hover:border-[#d8c39a]"
          >
            <span className="inline-flex items-center gap-1 font-semibold text-[#d8c39a] tabular-nums">
              <Star size={14} fill="currentColor" aria-hidden="true" />
              <span>{stats.total > 0 ? stats.average.toFixed(1) : '—'}</span>
            </span>
            <span className="h-3.5 w-px bg-[rgba(243,237,226,0.18)]" aria-hidden="true" />
            <span className="text-[12px] text-[#c7c0b3] tabular-nums">
              {stats.total === 0
                ? 'No ratings yet'
                : `${stats.total} ${stats.total === 1 ? 'Rating' : 'Ratings'}`}
            </span>
            <ChevronRight size={14} className="text-[#8f887b]" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => {
              setShowWriteForm(false);
              setPanel('reviews');
            }}
            className="btn-outline-luxury inline-flex h-11 cursor-pointer items-center gap-2 px-4 text-[11px] font-semibold uppercase tracking-[0.12em]"
          >
            <MessageSquareText size={14} aria-hidden="true" />
            <span>View Reviews{stats.total > 0 ? ` (${stats.total})` : ''}</span>
          </button>
        </div>
      </div>

      {/* PANEL 1: Dedicated Ratings Breakdown Modal (NO review comments mixed in) */}
      {panel === 'ratings' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Ratings Breakdown"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPanel(null);
          }}
          className="ff-modal-backdrop fixed inset-0 z-[160] flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]"
        >
          <div className="ff-modal-panel w-full max-w-[440px] border border-[rgba(216,195,154,0.32)] bg-[#0d0d10] p-6 text-[#f3ede2] shadow-[0_24px_80px_rgba(0,0,0,0.85)]">
            <div className="flex items-start justify-between gap-3 border-b border-[rgba(243,237,226,0.1)] pb-4">
              <div>
                <p className="m-0 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#d8c39a]">
                  Rating Distribution
                </p>
                <h3 className="m-0 mt-1 font-display text-[26px] font-normal text-[#f3ede2]">
                  Ratings Breakdown
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPanel(null)}
                aria-label="Close ratings breakdown"
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-[rgba(243,237,226,0.2)] bg-transparent text-[#f3ede2] hover:border-[#d8c39a] hover:text-[#d8c39a]"
              >
                <X size={15} />
              </button>
            </div>

            {loading ? (
              <p className="py-8 text-center text-[13px] text-[#a69e90]">Loading ratings...</p>
            ) : stats.total === 0 ? (
              <div className="py-8 text-center">
                <p className="m-0 text-[14px] text-[#c7c0b3]">No customer ratings submitted yet.</p>
                <p className="m-0 mt-1 text-[12px] text-[#8f887b]">
                  Only real published customer ratings appear here.
                </p>
              </div>
            ) : (
              <div className="mt-5">
                <div className="flex items-end gap-4 border-b border-[rgba(243,237,226,0.08)] pb-5">
                  <span className="font-display text-[54px] font-normal leading-none text-[#f3ede2] tabular-nums">
                    {stats.average.toFixed(1)}
                  </span>
                  <div className="pb-1">
                    <div className="flex items-center gap-1 text-[#d8c39a]">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star
                          key={s}
                          size={16}
                          fill={s <= Math.round(stats.average) ? 'currentColor' : 'none'}
                        />
                      ))}
                    </div>
                    <p className="m-0 mt-1 text-[12px] text-[#a69e90] tabular-nums">
                      Based on {stats.total} {stats.total === 1 ? 'rating' : 'ratings'}
                    </p>
                  </div>
                </div>

                <div className="mt-5 space-y-3" aria-label="Star distribution">
                  {stats.rows.map((row) => (
                    <div key={row.star} className="grid grid-cols-[44px_1fr_42px_42px] items-center gap-2.5 text-[12.5px] tabular-nums">
                      <span className="text-[#e6dfd3]">{row.star} ★</span>
                      <div className="h-2 overflow-hidden bg-[#1a1a20]" role="progressbar" aria-valuenow={row.percentage} aria-valuemin={0} aria-valuemax={100}>
                        <div
                          className="h-full bg-[#d8c39a] transition-all duration-500 ease-out"
                          style={{ width: `${row.percentage}%` }}
                        />
                      </div>
                      <span className="text-right text-[#a69e90]">{row.percentage}%</span>
                      <span className="text-right text-[#7f786b]">({row.count})</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-6 flex items-center justify-end gap-2.5 border-t border-[rgba(243,237,226,0.1)] pt-4">
              <button
                type="button"
                onClick={() => setPanel(null)}
                className="h-9 cursor-pointer border border-[rgba(243,237,226,0.2)] bg-transparent px-4 text-[11px] uppercase tracking-[0.12em] text-[#c7c0b3]"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowWriteForm(false);
                  setPanel('reviews');
                }}
                className="btn-champagne h-9 cursor-pointer px-4 text-[11px] font-semibold uppercase tracking-[0.12em]"
              >
                View Reviews
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PANEL 2: Dedicated Reviews Drawer/Modal (Reviews, Store Replies, Pagination & Write a Review) */}
      {panel === 'reviews' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Customer Reviews"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPanel(null);
          }}
          className="ff-drawer-backdrop fixed inset-0 z-[160] flex justify-end bg-black/75 backdrop-blur-[2px]"
        >
          <div className="ff-drawer-panel flex h-full w-full max-w-[520px] flex-col border-l border-[rgba(216,195,154,0.3)] bg-[#0b0b0d] text-[#f3ede2] shadow-[0_0_80px_rgba(0,0,0,0.85)]">
            <div className="flex items-center justify-between gap-3 border-b border-[rgba(243,237,226,0.12)] px-6 py-5">
              <div>
                <p className="m-0 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#d8c39a]">
                  {stats.total > 0 ? `${stats.average.toFixed(1)} ★ · ${stats.total} ${stats.total === 1 ? 'Review' : 'Reviews'}` : 'Customer Voices'}
                </p>
                <h3 className="m-0 mt-0.5 font-display text-[26px] font-normal text-[#f3ede2]">
                  Customer Reviews
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPanel(null)}
                aria-label="Close reviews panel"
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[rgba(243,237,226,0.2)] bg-transparent text-[#f3ede2] hover:border-[#d8c39a] hover:text-[#d8c39a]"
              >
                <X size={16} />
              </button>
            </div>

            <div className="flex items-center justify-between gap-3 border-b border-[rgba(243,237,226,0.08)] bg-[#0f0f11] px-6 py-3">
              <span className="text-[12px] text-[#a69e90]">
                {alreadyReviewed ? 'You have reviewed this style.' : 'Own or tried this piece?'}
              </span>
              {!alreadyReviewed && (
                <button
                  type="button"
                  onClick={() => setShowWriteForm((v) => !v)}
                  className="btn-champagne inline-flex h-8 cursor-pointer items-center px-3.5 text-[10.5px] font-semibold uppercase tracking-[0.12em]"
                >
                  {showWriteForm ? 'Hide Form' : 'Write a Review'}
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
              {notice && (
                <p role="status" className="m-0 border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5 text-[12.5px] text-emerald-200">
                  {notice}
                </p>
              )}

              {/* Write a Review Entry Point */}
              {showWriteForm && !alreadyReviewed && (
                <div id="write-review" className="ff-panel-in border border-[rgba(216,195,154,0.3)] bg-[#0f0f11] p-4">
                  <h4 className="m-0 font-display text-[21px] font-normal text-[#f3ede2]">
                    Write a Review
                  </h4>
                  {!user ? (
                    <p className="mt-2 text-[13px] leading-relaxed text-[#a69e90]">
                      Please{' '}
                      <Link
                        to="/account"
                        onClick={() => setPanel(null)}
                        className="text-[#d8c39a] underline"
                      >
                        sign in
                      </Link>{' '}
                      to rate and review this product. One review per customer keeps ratings authentic.
                    </p>
                  ) : (
                    <form onSubmit={handleSubmit} className="mt-3 space-y-3.5">
                      {checkingEligibility ? (
                        <p className="m-0 text-[11px] text-[#7f786b]">
                          Checking order history for verified badge...
                        </p>
                      ) : eligibleOrder ? (
                        <p className="m-0 text-[11px] text-emerald-300">
                          Verified delivered order: {eligibleOrder.publicOrderNumber}
                        </p>
                      ) : null}

                      <div>
                        <span className="block text-[10.5px] uppercase tracking-[0.14em] text-[#a69e90]">
                          Your Rating
                        </span>
                        <div className="mt-1.5 flex gap-1.5">
                          {[1, 2, 3, 4, 5].map((s) => (
                            <button
                              key={s}
                              type="button"
                              onClick={() => setRating(s)}
                              aria-label={`Rate ${s} out of 5 stars`}
                              className={`cursor-pointer border p-2 transition-colors ${
                                s <= rating
                                  ? 'border-[#d8c39a] bg-[rgba(216,195,154,0.14)] text-[#d8c39a]'
                                  : 'border-[rgba(243,237,226,0.16)] bg-[#141418] text-[#7f786b]'
                              }`}
                            >
                              <Star size={15} fill={s <= rating ? 'currentColor' : 'none'} />
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="text-[10.5px] uppercase tracking-[0.14em] text-[#a69e90]">
                          Title (Optional)
                        </label>
                        <input
                          value={title}
                          onChange={(e) => setTitle(e.target.value)}
                          placeholder="e.g., Sharp shoulder drape and soft cotton"
                          className="mt-1 h-9 w-full border border-[rgba(243,237,226,0.2)] bg-[#141418] px-3 text-[13px] text-[#f3ede2] outline-none focus:border-[#d8c39a]"
                        />
                      </div>

                      <div>
                        <label className="text-[10.5px] uppercase tracking-[0.14em] text-[#a69e90]">
                          Review *
                        </label>
                        <textarea
                          required
                          minLength={5}
                          rows={3}
                          value={comment}
                          onChange={(e) => setComment(e.target.value)}
                          placeholder="Share how it fits, fabric feel, and styling..."
                          className="mt-1 w-full border border-[rgba(243,237,226,0.2)] bg-[#141418] p-2.5 text-[13px] text-[#f3ede2] outline-none focus:border-[#d8c39a]"
                        />
                      </div>

                      {error && <p className="m-0 text-[12px] text-rose-300">{error}</p>}

                      <button
                        type="submit"
                        disabled={submitting}
                        className="btn-champagne inline-flex h-9 cursor-pointer items-center px-5 text-[11px] font-semibold uppercase tracking-[0.12em] disabled:opacity-50"
                      >
                        {submitting ? 'Submitting...' : 'Submit Review'}
                      </button>
                    </form>
                  )}
                </div>
              )}

              {/* Published Review List */}
              {loading ? (
                <p className="py-6 text-center text-[13px] text-[#a69e90]">Loading reviews...</p>
              ) : reviews.length === 0 ? (
                <div className="border border-[rgba(243,237,226,0.1)] bg-[#0f0f11] p-8 text-center">
                  <p className="m-0 text-[14px] text-[#c7c0b3]">
                    Be the first customer to review this style.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {visibleReviews.map((rev) => (
                    <article
                      key={rev.id}
                      className="border border-[rgba(243,237,226,0.1)] bg-[#0f0f11] p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <div className="flex text-[#d8c39a]">
                            {[1, 2, 3, 4, 5].map((s) => (
                              <Star key={s} size={12} fill={s <= rev.rating ? 'currentColor' : 'none'} />
                            ))}
                          </div>
                          <span className="text-[12.5px] font-semibold text-[#f3ede2]">
                            {formatReviewerDisplayName(rev.customerName)}
                          </span>
                          {rev.verifiedPurchase && (
                            <span className="inline-flex items-center gap-1 border border-emerald-500/35 bg-emerald-500/10 px-1.5 py-0.5 text-[9.5px] font-medium uppercase tracking-[0.08em] text-emerald-300">
                              <CheckCircle2 size={10} />
                              <span>Verified</span>
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-[#7f786b]">
                          {formatDateTime(rev.createdAt)}
                        </span>
                      </div>

                      {rev.title && (
                        <h4 className="m-0 mt-2 text-[13.5px] font-semibold text-[#f3ede2]">
                          {rev.title}
                        </h4>
                      )}
                      <p className="m-0 mt-1 text-[13px] leading-relaxed text-[#c7c0b3]">
                        {rev.comment}
                      </p>

                      {rev.adminReply && (
                        <div className="mt-3 border-l-2 border-[#d8c39a] bg-[#141418] px-3.5 py-2.5">
                          <p className="m-0 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#d8c39a]">
                            FORM &amp; FIT Store Reply
                            {rev.adminRepliedAt ? ` · ${formatDateTime(rev.adminRepliedAt)}` : ''}
                          </p>
                          <p className="m-0 mt-1 text-[12.5px] leading-relaxed text-[#f3ede2]">
                            {rev.adminReply}
                          </p>
                        </div>
                      )}
                    </article>
                  ))}

                  {reviews.length > visibleCount && (
                    <button
                      type="button"
                      onClick={() => setVisibleCount((c) => c + REVIEWS_PAGE_SIZE)}
                      className="btn-outline-luxury h-10 w-full cursor-pointer text-[11px] font-semibold uppercase tracking-[0.12em]"
                    >
                      Show More Reviews ({reviews.length - visibleCount} remaining)
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
