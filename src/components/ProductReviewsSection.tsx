import { CheckCircle2, Star } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import {
  fetchEligibleDeliveredOrderForReview,
  fetchVisibleProductReviews,
  submitProductReview,
} from '../lib/firestoreService';
import { formatDateTime } from '../lib/format';
import type { OrderRecord, ProductRecord, ProductReviewRecord } from '../types/commerce';

export function ProductReviewsSection({ product }: { product: ProductRecord }) {
  const { user, profile } = useStore();
  const [reviews, setReviews] = useState<ProductReviewRecord[]>([]);
  const [eligibleOrder, setEligibleOrder] = useState<OrderRecord | null>(null);
  const [checkingEligibility, setCheckingEligibility] = useState(false);
  const [loading, setLoading] = useState(true);
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState('');
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setReviews(await fetchVisibleProductReviews(product.id));
    } finally {
      setLoading(false);
    }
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
    load();
  }, [load]);

  useEffect(() => {
    if (window.location.hash === '#write-review') {
      const el = document.getElementById('write-review');
      if (el) {
        setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'center' }), 120);
      }
    }
  }, [product.id]);

  const stats = useMemo(() => {
    const total = reviews.length;
    const avg = total > 0 ? reviews.reduce((s, r) => s + r.rating, 0) / total : 0;
    const counts = [5, 4, 3, 2, 1].map((star) => ({
      star,
      count: reviews.filter((r) => r.rating === star).length,
    }));
    return { total, avg, counts };
  }, [reviews]);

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
        customerName:
          profile?.fullName || user?.displayName || user?.email?.split('@')[0] || 'Customer',
      });
      setTitle('');
      setComment('');
      setRating(5);
      setNotice(
        res.verifiedPurchase
          ? 'Thank you! Your verified review has been published.'
          : 'Thank you! Your review has been published.'
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit review.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="mt-20 border-t border-[rgba(243,237,226,0.12)] pt-14">
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-[0.85fr_1.15fr]">
        {/* Summary & Distribution */}
        <div className="space-y-6">
          <div>
            <p className="m-0 text-[11px] font-medium uppercase tracking-[0.2em] text-[#d8c39a]">
              Customer Feedback
            </p>
            <h2 className="mt-1 font-display text-[32px] font-normal text-[#f3ede2]">
              Ratings &amp; Reviews
            </h2>
          </div>

          <div className="border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-6">
            <div className="flex items-end gap-4">
              <span className="font-display text-[52px] font-normal leading-none text-[#f3ede2] tabular-nums">
                {stats.total > 0 ? stats.avg.toFixed(1) : '—'}
              </span>
              <div className="pb-1">
                <div className="flex items-center gap-1 text-[#d8c39a]">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <Star
                      key={s}
                      size={15}
                      fill={s <= Math.round(stats.avg) ? 'currentColor' : 'none'}
                    />
                  ))}
                </div>
                <p className="m-0 mt-1 text-[12px] text-[#a69e90] tabular-nums">
                  {stats.total === 0
                    ? 'No reviews yet'
                    : `Based on ${stats.total} ${stats.total === 1 ? 'review' : 'reviews'}`}
                </p>
              </div>
            </div>

            <div className="mt-5 space-y-2">
              {stats.counts.map((c) => {
                const pct = stats.total > 0 ? (c.count / stats.total) * 100 : 0;
                return (
                  <div key={c.star} className="flex items-center gap-3 text-[12px] tabular-nums">
                    <span className="w-10 text-[#c7c0b3]">{c.star} ★</span>
                    <div className="h-1.5 flex-1 bg-[#1b1b22]">
                      <div className="h-full bg-[#d8c39a]" style={{ width: `${pct}%` }} />
                    </div>
                    <span className="w-8 text-right text-[#a69e90]">{c.count}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Review Submission Form */}
          <div id="write-review" className="border border-[rgba(216,195,154,0.24)] bg-[#0f0f11] p-6">
            <h3 className="m-0 font-display text-[22px] font-normal text-[#f3ede2]">
              Write a Review
            </h3>
            {!user ? (
              <p className="mt-2 text-[13px] leading-relaxed text-[#a69e90]">
                Please{' '}
                <Link to="/account" className="text-[#d8c39a] underline">
                  sign in
                </Link>{' '}
                to rate and review this product. One review per customer helps keep ratings authentic.
              </p>
            ) : alreadyReviewed ? (
              <div className="mt-2 space-y-2">
                {notice && (
                  <p className="m-0 border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-[12.5px] text-emerald-200">
                    {notice}
                  </p>
                )}
                <p className="m-0 text-[13px] text-emerald-300">
                  You have already submitted a review for this product. Thank you for your feedback!
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="mt-4 space-y-4">
                {checkingEligibility ? (
                  <p className="m-0 text-[11.5px] text-[#7f786b]">
                    Checking order history for verified badge...
                  </p>
                ) : eligibleOrder ? (
                  <p className="m-0 text-[11.5px] text-emerald-300">
                    Verified delivered order: {eligibleOrder.publicOrderNumber}
                  </p>
                ) : null}
                <div>
                  <span className="block text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">
                    Your Rating
                  </span>
                  <div className="mt-2 flex gap-1.5">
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
                        <Star size={16} fill={s <= rating ? 'currentColor' : 'none'} />
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">
                    Review Title (Optional)
                  </label>
                  <input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., Sharp shoulder drape and soft cotton"
                    className="mt-1.5 h-10 w-full border border-[rgba(243,237,226,0.2)] bg-[#141418] px-3 text-[13px] text-[#f3ede2] outline-none focus:border-[#d8c39a]"
                  />
                </div>

                <div>
                  <label className="text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">
                    Review *
                  </label>
                  <textarea
                    required
                    minLength={5}
                    rows={3}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="Share how it fits, fabric feel, and styling..."
                    className="mt-1.5 w-full border border-[rgba(243,237,226,0.2)] bg-[#141418] p-3 text-[13px] text-[#f3ede2] outline-none focus:border-[#d8c39a]"
                  />
                </div>

                {error && <p className="m-0 text-[12.5px] text-rose-300">{error}</p>}
                {notice && <p className="m-0 text-[12.5px] text-emerald-300">{notice}</p>}

                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-champagne inline-flex h-10 cursor-pointer items-center px-6 text-[11px] font-semibold uppercase tracking-[0.12em] disabled:opacity-50"
                >
                  {submitting ? 'Submitting...' : 'Submit Review'}
                </button>
              </form>
            )}
          </div>
        </div>

        {/* Review List */}
        <div>
          {loading ? (
            <p className="text-[14px] text-[#a69e90]">Loading reviews...</p>
          ) : reviews.length === 0 ? (
            <div className="border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-10 text-center text-[14px] text-[#a69e90]">
              Be the first customer to review this style.
            </div>
          ) : (
            <div className="space-y-4">
              {reviews.map((rev) => (
                <article
                  key={rev.id}
                  className="border border-[rgba(243,237,226,0.1)] bg-[#0f0f11] p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="flex text-[#d8c39a]">
                        {[1, 2, 3, 4, 5].map((s) => (
                          <Star key={s} size={13} fill={s <= rev.rating ? 'currentColor' : 'none'} />
                        ))}
                      </div>
                      <span className="text-[13px] font-semibold text-[#f3ede2]">
                        {rev.customerName}
                      </span>
                      {rev.verifiedPurchase && (
                        <span className="inline-flex items-center gap-1 border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.08em] text-emerald-300">
                          <CheckCircle2 size={10} />
                          <span>Verified Purchase</span>
                        </span>
                      )}
                    </div>
                    <span className="text-[11.5px] text-[#7f786b]">
                      {formatDateTime(rev.createdAt)}
                    </span>
                  </div>
                  {rev.title && (
                    <h4 className="m-0 mt-2.5 text-[14px] font-semibold text-[#f3ede2]">
                      {rev.title}
                    </h4>
                  )}
                  <p className="m-0 mt-1.5 text-[13.5px] leading-relaxed text-[#c7c0b3]">
                    {rev.comment}
                  </p>
                </article>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
