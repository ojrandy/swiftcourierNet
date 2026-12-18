import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  CheckCircle2,
  EyeOff,
  Globe,
  Mail,
  MessageSquareReply,
  Package,
  RefreshCw,
  RotateCcw,
  Star,
  Trash2,
  Truck,
  User,
  XCircle,
  CalendarDays
} from 'lucide-react';
import { api } from '../../services/api';
import { COMPANY } from '../../config/brand';
import {
  RATING_WORDS,
  REJECTION_REASONS,
  REVIEW_LIMITS,
  reviewCountryName,
  summarizeRatings,
  type AdminReview,
  type ReviewStatus
} from '../../shared/reviews';
import './ReviewsView.css';

// Admin moderation for customer reviews (CONTENT.md §14.6). Reviews are published exactly as
// written: the console can publish, hide, reject (with a reason), mark verified and reply.

interface ReviewsViewProps {
  searchQuery: string;
  /** Called after any change so the sidebar's pending count stays in step. */
  onReviewsChanged?: (reviews: AdminReview[]) => void;
}

type Filter = ReviewStatus | 'ALL';

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'PENDING', label: 'Pending' },
  { value: 'PUBLISHED', label: 'Published' },
  { value: 'HIDDEN', label: 'Hidden' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'ALL', label: 'All' },
];

const STATUS_LABEL: Record<ReviewStatus, string> = {
  PENDING: 'Pending',
  PUBLISHED: 'Published',
  HIDDEN: 'Hidden',
  REJECTED: 'Rejected',
};

const formatWhen = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const formatDay = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

const Stars: React.FC<{ value: number }> = ({ value }) => (
  <span className="rva-stars" role="img" aria-label={`Rated ${value} out of 5`}>
    {[1, 2, 3, 4, 5].map((n) => (
      <span key={n} className={`rva-star ${n <= value ? 'on' : ''}`}>
        <Star size={12} aria-hidden="true" fill="currentColor" strokeWidth={0} />
      </span>
    ))}
  </span>
);

export const ReviewsView: React.FC<ReviewsViewProps> = ({ searchQuery, onReviewsChanged }) => {
  const [reviews, setReviews] = useState<AdminReview[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('PENDING');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState<string>('');
  const [replyingId, setReplyingId] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getAdminReviews();
      setReviews(data);
      onReviewsChanged?.(data);
    } catch (err: any) {
      setError(err?.message || 'Could not load reviews.');
    } finally {
      setLoading(false);
    }
  }, [onReviewsChanged]);

  useEffect(() => {
    load();
  }, [load]);

  const update = async (id: string, changes: Parameters<typeof api.updateReview>[1]) => {
    setBusyId(id);
    setError(null);
    try {
      const updated = await api.updateReview(id, changes);
      const next = reviews.map((r) => (r.id === id ? updated : r));
      setReviews(next);
      onReviewsChanged?.(next);
      return true;
    } catch (err: any) {
      setError(`Could not update ${id}: ${err?.message || 'server error'}`);
      return false;
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (id: string) => {
    if (!window.confirm("Delete this review permanently? This can't be undone.")) return;
    setBusyId(id);
    setError(null);
    try {
      await api.deleteReview(id);
      const next = reviews.filter((r) => r.id !== id);
      setReviews(next);
      onReviewsChanged?.(next);
    } catch (err: any) {
      setError(`Could not delete ${id}: ${err?.message || 'server error'}`);
    } finally {
      setBusyId(null);
    }
  };

  const startReject = (id: string) => {
    setRejectingId(id);
    setRejectReason('');
  };
  const confirmReject = async (id: string) => {
    if (!rejectReason) return;
    if (await update(id, { status: 'REJECTED', rejectionReason: rejectReason })) setRejectingId(null);
  };

  const startReply = (r: AdminReview) => {
    setReplyingId(r.id);
    setReplyDraft(r.reply?.body || '');
  };
  const saveReply = async (id: string, text: string | null) => {
    if (await update(id, { reply: text })) setReplyingId(null);
  };

  const counts = useMemo(() => {
    const c: Record<Filter, number> = { ALL: reviews.length, PENDING: 0, PUBLISHED: 0, HIDDEN: 0, REJECTED: 0 };
    for (const r of reviews) c[r.status]++;
    return c;
  }, [reviews]);

  const published = useMemo(() => summarizeRatings(reviews.filter((r) => r.status === 'PUBLISHED').map((r) => r.rating)), [reviews]);

  const visible = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return reviews.filter((r) => {
      if (filter !== 'ALL' && r.status !== filter) return false;
      if (!q) return true;
      return [r.id, r.name, r.email, r.title, r.body, r.trackingNumber, r.countryCode, reviewCountryName(r.countryCode), r.service]
        .some((field) => field?.toLowerCase().includes(q));
    });
  }, [reviews, filter, searchQuery]);

  return (
    <div className="ngf-messages-workspace rva-workspace animate-fade-in">
      {/* Stats */}
      <div className="rva-stats">
        <div className="rva-stat highlight">
          <span>Waiting for review</span>
          <strong className="font-mono">{counts.PENDING}</strong>
        </div>
        <div className="rva-stat">
          <span>Published</span>
          <strong className="font-mono">{counts.PUBLISHED}</strong>
        </div>
        <div className="rva-stat">
          <span>Public average</span>
          <strong className="font-mono">
            {published.count ? published.average.toFixed(1) : '–'}
            {published.count > 0 && <Star size={16} aria-hidden="true" fill="currentColor" strokeWidth={0} className="rva-stat-star" />}
          </strong>
        </div>
        <div className="rva-stat">
          <span>Hidden / rejected</span>
          <strong className="font-mono">{counts.HIDDEN + counts.REJECTED}</strong>
        </div>
      </div>

      <div className="messages-toolbar">
        <div className="messages-filters" role="tablist" aria-label="Filter reviews">
          {FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              role="tab"
              aria-selected={filter === f.value}
              className={`messages-filter-btn ${filter === f.value ? 'active' : ''}`}
              onClick={() => setFilter(f.value)}
            >
              {f.label} <span className="font-mono">{counts[f.value]}</span>
            </button>
          ))}
        </div>
        <button type="button" className="messages-refresh-btn" onClick={load} disabled={loading}>
          <RefreshCw size={14} className={loading ? 'spin' : ''} />
          <span>Refresh</span>
        </button>
      </div>

      <p className="rva-policy">
        <AlertTriangle size={14} aria-hidden="true" />
        Reviews are published exactly as written. Reject a review only for the reasons listed, never for its rating.
      </p>

      {error && (
        <div className="messages-error">
          <AlertTriangle size={16} />
          <span>{error}</span>
        </div>
      )}

      {!loading && visible.length === 0 && (
        <div className="messages-empty">
          <Star size={28} />
          <strong>{reviews.length === 0 ? 'No reviews yet' : filter === 'PENDING' && !searchQuery ? 'Nothing waiting for review' : 'No reviews match'}</strong>
          <p>{reviews.length === 0 || (filter === 'PENDING' && !searchQuery) ? 'New reviews from the public Reviews page will appear here.' : 'Try another filter or clear the search.'}</p>
        </div>
      )}

      <div className="rva-list">
        {visible.map((r) => {
          const busy = busyId === r.id;
          return (
            <article key={r.id} className={`rva-card status-${r.status.toLowerCase()}`}>
              <header className="rva-card-head">
                <div className="rva-rating">
                  <Stars value={r.rating} />
                  <span className="rva-rating-word">{RATING_WORDS[r.rating]}</span>
                </div>
                <span className={`rva-status ${r.status.toLowerCase()}`}>{STATUS_LABEL[r.status]}</span>
                {r.verified && (
                  <span className="rva-verified"><BadgeCheck size={13} aria-hidden="true" /> Verified</span>
                )}
                <div className="rva-ref">
                  <span className="font-mono">{r.id}</span>
                  <small>Submitted {formatWhen(r.createdAt)}</small>
                </div>
              </header>

              <h3 className="rva-title">{r.title}</h3>
              <p className="rva-body">{r.body}</p>

              <div className="rva-details">
                <div><User size={14} /><span>{r.name}</span><small>shown as “{r.displayName}”</small></div>
                <div><Mail size={14} /><a href={`mailto:${r.email}?subject=${encodeURIComponent(`Your review ${r.id}`)}`}>{r.email}</a></div>
                <div><Globe size={14} /><span>{reviewCountryName(r.countryCode)}</span></div>
                {r.service && <div><Truck size={14} /><span>{r.service}</span></div>}
                {r.experienceDate && <div><CalendarDays size={14} /><span>Experience {formatDay(r.experienceDate)}</span></div>}
                {r.trackingNumber && (
                  <div>
                    <Package size={14} />
                    <span className="font-mono">{r.trackingNumber}</span>
                    <small className={r.shipmentMatch ? 'rva-match yes' : 'rva-match no'}>
                      {r.shipmentMatch ? 'Matches a shipment' : 'No matching shipment'}
                    </small>
                  </div>
                )}
              </div>

              {r.status === 'REJECTED' && r.rejectionReason && (
                <p className="rva-reason"><XCircle size={14} aria-hidden="true" /> Rejected: {r.rejectionReason}</p>
              )}

              {r.reply && replyingId !== r.id && (
                <div className="rva-reply">
                  <strong>Reply from {COMPANY}</strong>
                  <p>{r.reply.body}</p>
                </div>
              )}

              {replyingId === r.id && (
                <div className="rva-reply-editor">
                  <label htmlFor={`reply-${r.id}`}>Reply from {COMPANY}</label>
                  <textarea
                    id={`reply-${r.id}`}
                    rows={4}
                    value={replyDraft}
                    maxLength={REVIEW_LIMITS.replyMax}
                    onChange={(e) => setReplyDraft(e.target.value)}
                  />
                  <div className="rva-inline-actions">
                    <button type="button" className="message-action primary" disabled={busy || !replyDraft.trim()} onClick={() => saveReply(r.id, replyDraft)}>
                      <CheckCircle2 size={14} /><span>Save reply</span>
                    </button>
                    {r.reply && (
                      <button type="button" className="message-action" disabled={busy} onClick={() => saveReply(r.id, null)}>
                        <Trash2 size={14} /><span>Remove reply</span>
                      </button>
                    )}
                    <button type="button" className="message-action" disabled={busy} onClick={() => setReplyingId(null)}>
                      <span>Cancel</span>
                    </button>
                  </div>
                </div>
              )}

              {rejectingId === r.id && (
                <div className="rva-reject-box">
                  <label htmlFor={`reject-${r.id}`}>Reason for rejecting</label>
                  <select id={`reject-${r.id}`} value={rejectReason} onChange={(e) => setRejectReason(e.target.value)}>
                    <option value="">Choose a reason…</option>
                    {REJECTION_REASONS.map((reason) => <option key={reason} value={reason}>{reason}</option>)}
                  </select>
                  <div className="rva-inline-actions">
                    <button type="button" className="message-action danger" disabled={busy || !rejectReason} onClick={() => confirmReject(r.id)}>
                      <XCircle size={14} /><span>Reject</span>
                    </button>
                    <button type="button" className="message-action" disabled={busy} onClick={() => setRejectingId(null)}>
                      <span>Cancel</span>
                    </button>
                  </div>
                </div>
              )}

              <div className="message-actions rva-actions">
                {(r.status === 'PENDING' || r.status === 'HIDDEN') && (
                  <button type="button" className="message-action success" disabled={busy} onClick={() => update(r.id, { status: 'PUBLISHED' })}>
                    <CheckCircle2 size={14} /><span>Publish</span>
                  </button>
                )}
                {r.status === 'PENDING' && rejectingId !== r.id && (
                  <button type="button" className="message-action" disabled={busy} onClick={() => startReject(r.id)}>
                    <XCircle size={14} /><span>Reject</span>
                  </button>
                )}
                {r.status === 'PUBLISHED' && (
                  <button type="button" className="message-action" disabled={busy} onClick={() => update(r.id, { status: 'HIDDEN' })}>
                    <EyeOff size={14} /><span>Hide from site</span>
                  </button>
                )}
                {(r.status === 'HIDDEN' || r.status === 'REJECTED') && (
                  <button type="button" className="message-action" disabled={busy} onClick={() => update(r.id, { status: 'PENDING' })}>
                    <RotateCcw size={14} /><span>Move back to pending</span>
                  </button>
                )}
                <button type="button" className="message-action" disabled={busy} onClick={() => update(r.id, { verified: !r.verified })}>
                  <BadgeCheck size={14} /><span>{r.verified ? 'Remove verified' : 'Mark as verified'}</span>
                </button>
                {replyingId !== r.id && r.status !== 'REJECTED' && (
                  <button type="button" className="message-action" disabled={busy} onClick={() => startReply(r)}>
                    <MessageSquareReply size={14} /><span>Reply</span>
                  </button>
                )}
                <button type="button" className="message-action danger rva-delete" disabled={busy} onClick={() => remove(r.id)}>
                  <Trash2 size={14} /><span>Delete permanently</span>
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
