import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BadgeCheck,
  CheckCircle2,
  ChevronDown,
  MessageSquareQuote,
  PenLine,
  RefreshCw,
  ShieldCheck,
  Star,
  X
} from 'lucide-react';
import { COMPANY, COMPANY_SHORT, LOGO_WEB, TRACKING_ID_EXAMPLE } from '../config/brand';
import { api } from '../services/api';
import { CountrySelect } from '../components/forms/CountrySelect';
import {
  MIN_REVIEWS_FOR_SCORE,
  RATING_WORDS,
  REVIEW_LIMITS,
  REVIEW_SERVICES,
  ratingWord,
  reviewCountryName,
  summarizeRatings,
  validateReviewSubmission,
  type PublicReview,
  type ReviewField,
  type ReviewSort,
  type ReviewSummary
} from '../shared/reviews';
import './ReviewsPage.css';

// Customer reviews (CONTENT.md §14). `view` comes from the hash: #/reviews or #/reviews/write.

const PAGE_SIZE = 10;

const SORT_OPTIONS: { value: ReviewSort; label: string }[] = [
  { value: 'recent', label: 'Most recent' },
  { value: 'highest', label: 'Highest rated' },
  { value: 'lowest', label: 'Lowest rated' },
];

const HOW_REVIEWS_WORK = [
  'Anyone who has used our services can write a review.',
  'Our team checks every review before it appears. We publish positive and negative reviews alike.',
  'We only turn down reviews that contain personal data, abusive language, advertising or content unrelated to a shipment, and we never edit your words.',
  `"Verified shipment" means our team matched the review to a real ${COMPANY} shipment.`,
];

const formatDay = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
// experienceDate is a calendar date (YYYY-MM-DD): read it in UTC so it never shifts a day.
const formatMonth = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// ---------------------------------------------------------------------------------------------
// Stars: five boxes; `value` may be fractional (an average), which part-fills the last box.
// ---------------------------------------------------------------------------------------------
export const StarRating: React.FC<{ value: number; size?: 'sm' | 'md' | 'lg'; label?: string }> = ({ value, size = 'md', label }) => (
  <span className={`rv-stars rv-stars-${size}`} role="img" aria-label={label ?? `Rated ${value} out of 5`}>
    {[1, 2, 3, 4, 5].map((n) => {
      const fill = Math.max(0, Math.min(1, value - (n - 1)));
      return (
        <span key={n} className="rv-star-box" style={{ '--rv-fill': `${Math.round(fill * 100)}%` } as React.CSSProperties}>
          <Star aria-hidden="true" fill="currentColor" strokeWidth={0} />
        </span>
      );
    })}
  </span>
);

// Initials avatar; the tone is picked from the name so a reviewer always gets the same one.
const AVATAR_TONES = 6;
const Avatar: React.FC<{ name: string }> = ({ name }) => {
  const initials = name.replace(/\./g, '').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return <span className={`rv-avatar rv-tone-${h % AVATAR_TONES}`} aria-hidden="true">{initials || '?'}</span>;
};

// ---------------------------------------------------------------------------------------------
// One review
// ---------------------------------------------------------------------------------------------
const LONG_REVIEW = 520;

const ReviewCard: React.FC<{ review: PublicReview; index: number }> = ({ review, index }) => {
  const [expanded, setExpanded] = useState(false);
  const long = review.body.length > LONG_REVIEW;
  const body = long && !expanded ? `${review.body.slice(0, LONG_REVIEW).replace(/\s+\S*$/, '')}…` : review.body;
  const headingId = useId();

  return (
    <article className="rv-card" style={{ '--rv-i': Math.min(index, 8) } as React.CSSProperties} aria-labelledby={headingId}>
      <header className="rv-card-head">
        <Avatar name={review.displayName} />
        <div className="rv-card-author">
          <strong>{review.displayName}</strong>
          <span>{reviewCountryName(review.countryCode)}</span>
        </div>
        {review.sample && <span className="rv-sample-tag">Sample</span>}
      </header>

      <div className="rv-card-rating">
        <StarRating value={review.rating} size="sm" label={`Rated ${review.rating} out of 5: ${RATING_WORDS[review.rating]}`} />
        {review.verified && (
          <span className="rv-verified">
            <BadgeCheck size={15} aria-hidden="true" />
            Verified shipment
          </span>
        )}
        <time className="rv-card-date" dateTime={review.publishedAt}>{formatDay(review.publishedAt)}</time>
      </div>

      <h3 id={headingId} className="rv-card-title">{review.title}</h3>
      <p className="rv-card-body">
        {body}
        {long && (
          <>
            {' '}
            <button type="button" className="rv-link-btn" onClick={() => setExpanded((v) => !v)} aria-expanded={expanded}>
              {expanded ? 'Show less' : 'Read more'}
            </button>
          </>
        )}
      </p>

      {(review.experienceDate || review.service) && (
        <dl className="rv-card-meta">
          {review.experienceDate && (
            <div>
              <dt>Date of experience:</dt>
              <dd>{formatMonth(review.experienceDate)}</dd>
            </div>
          )}
          {review.service && (
            <div>
              <dt className="rv-visually-hidden">Service:</dt>
              <dd className="rv-service-chip">{review.service}</dd>
            </div>
          )}
        </dl>
      )}

      {review.reply && (
        <div className="rv-reply">
          <div className="rv-reply-head">
            <img src={LOGO_WEB} alt="" width={638} height={104} className="rv-reply-logo" loading="lazy" />
            <div>
              <strong>Reply from {COMPANY}</strong>
              <time dateTime={review.reply.at}>{formatDay(review.reply.at)}</time>
            </div>
          </div>
          <p>{review.reply.body}</p>
        </div>
      )}
    </article>
  );
};

// ---------------------------------------------------------------------------------------------
// Sidebar cards
// ---------------------------------------------------------------------------------------------
const RatingBreakdown: React.FC<{ summary: ReviewSummary; active: number | null; onSelect: (rating: number | null) => void }> = ({ summary, active, onSelect }) => (
  <section className="rv-side-card" aria-labelledby="rv-breakdown-title">
    <div className="rv-side-head">
      <h2 id="rv-breakdown-title">Rating breakdown</h2>
      {active && (
        <button type="button" className="rv-link-btn" onClick={() => onSelect(null)}>Clear filter</button>
      )}
    </div>
    <ul className="rv-bars">
      {[5, 4, 3, 2, 1].map((stars) => {
        const n = summary.counts[stars - 1];
        const pct = summary.count ? Math.round((n / summary.count) * 100) : 0;
        const isActive = active === stars;
        return (
          <li key={stars}>
            <button
              type="button"
              className={`rv-bar-row ${isActive ? 'active' : ''}`}
              onClick={() => onSelect(isActive ? null : stars)}
              aria-pressed={isActive}
              disabled={n === 0 && !isActive}
              aria-label={`${stars} ${stars === 1 ? 'star' : 'stars'}: ${pct}% (${n} ${n === 1 ? 'review' : 'reviews'})`}
            >
              <span className="rv-bar-label">{stars} {stars === 1 ? 'star' : 'stars'}</span>
              <span className="rv-bar-track"><span className="rv-bar-fill" style={{ width: `${pct}%` }} /></span>
              <span className="rv-bar-pct">{pct}%</span>
            </button>
          </li>
        );
      })}
    </ul>
  </section>
);

const HowReviewsWork: React.FC = () => (
  <section className="rv-side-card rv-trust-card" aria-labelledby="rv-how-title">
    <div className="rv-side-head">
      <h2 id="rv-how-title"><ShieldCheck size={18} aria-hidden="true" /> How reviews work</h2>
    </div>
    <ol className="rv-how-list">
      {HOW_REVIEWS_WORK.map((item, i) => (
        <li key={i}><span className="rv-how-num" aria-hidden="true">{i + 1}</span><span>{item}</span></li>
      ))}
    </ol>
  </section>
);

// ---------------------------------------------------------------------------------------------
// Write a review
// ---------------------------------------------------------------------------------------------
interface FormState {
  rating: number;
  title: string;
  body: string;
  service: string;
  experienceDate: string;
  trackingNumber: string;
  name: string;
  email: string;
  countryCode: string;
  consent: boolean;
  website: string;
}

const EMPTY_FORM: FormState = {
  rating: 0, title: '', body: '', service: '', experienceDate: '', trackingNumber: '',
  name: '', email: '', countryCode: '', consent: false, website: '',
};

const FIELD_ORDER: ReviewField[] = ['rating', 'title', 'body', 'service', 'experienceDate', 'trackingNumber', 'name', 'email', 'countryCode', 'consent'];

const ReviewForm: React.FC<{ onBack: () => void; onNavigate?: (page: string, param?: string) => void }> = ({ onBack, onNavigate }) => {
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [hover, setHover] = useState(0);
  const [errors, setErrors] = useState<Partial<Record<ReviewField, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [reference, setReference] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const uid = useId();
  const fid = (f: string) => `${uid}-${f}`;

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[key as ReviewField]) setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const focusFirstError = (errs: Partial<Record<ReviewField, string>>) => {
    const first = FIELD_ORDER.find((f) => errs[f]);
    if (!first) return;
    const el = formRef.current?.querySelector<HTMLElement>(`[data-field="${first}"]`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el?.querySelector<HTMLElement>('input, textarea, select')?.focus({ preventScroll: true });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setFormError(null);
    const payload = { ...form, service: form.service || undefined, experienceDate: form.experienceDate || undefined, trackingNumber: form.trackingNumber || undefined };
    const check = validateReviewSubmission(payload);
    if (!check.ok) {
      setErrors(check.fieldErrors);
      focusFirstError(check.fieldErrors);
      return;
    }
    setSubmitting(true);
    try {
      const saved = await api.submitReview(payload);
      setReference(saved.id);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: any) {
      if (err?.fieldErrors) {
        setErrors(err.fieldErrors);
        focusFirstError(err.fieldErrors);
      }
      setFormError(err?.message || "We couldn't send your review. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  if (reference) {
    return (
      <div className="rv-success-card" role="status">
        <span className="rv-success-icon"><CheckCircle2 size={34} aria-hidden="true" /></span>
        <h2>Thank you for your review</h2>
        <p>
          Your review <strong className="rv-mono">{reference}</strong> is with our team. Once it's approved, it will appear on this page.
        </p>
        <div className="rv-success-actions">
          <button type="button" className="ngf-btn-dark" onClick={onBack}>Back to reviews</button>
          <button type="button" className="ngf-btn-secondary" onClick={() => onNavigate?.('track')}>Track a shipment</button>
        </div>
      </div>
    );
  }

  const shown = hover || form.rating;
  const err = (f: ReviewField) => errors[f] && <p className="rv-field-error" id={fid(`${f}-err`)}>{errors[f]}</p>;
  const describedBy = (f: ReviewField, hint = false) =>
    [hint ? fid(`${f}-hint`) : '', errors[f] ? fid(`${f}-err`) : ''].filter(Boolean).join(' ') || undefined;

  return (
    <form ref={formRef} className="rv-form-card" onSubmit={handleSubmit} noValidate>
      {/* 1. Rating */}
      <fieldset className={`rv-field rv-rating-field ${errors.rating ? 'has-error' : ''}`} data-field="rating" aria-describedby={describedBy('rating')}>
        <legend>Rate your experience</legend>
        <div className="rv-picker" onMouseLeave={() => setHover(0)}>
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className={`rv-picker-star ${n <= shown ? 'on' : ''}`} onMouseEnter={() => setHover(n)}>
              <input
                type="radio"
                name={fid('rating')}
                value={n}
                checked={form.rating === n}
                onChange={() => set('rating', n)}
                className="rv-visually-hidden"
              />
              <Star aria-hidden="true" fill="currentColor" strokeWidth={0} />
              <span className="rv-visually-hidden">{n} {n === 1 ? 'star' : 'stars'}: {RATING_WORDS[n]}</span>
            </label>
          ))}
          <span className="rv-picker-word" aria-hidden="true">{shown ? RATING_WORDS[shown] : ''}</span>
        </div>
        {err('rating')}
      </fieldset>

      {/* 2. Title + review */}
      <div className={`rv-field ${errors.title ? 'has-error' : ''}`} data-field="title">
        <label htmlFor={fid('title')}>Give your review a title</label>
        <input
          id={fid('title')}
          type="text"
          value={form.title}
          maxLength={REVIEW_LIMITS.titleMax}
          placeholder="Sum up your experience in one line"
          onChange={(e) => set('title', e.target.value)}
          aria-invalid={Boolean(errors.title)}
          aria-describedby={describedBy('title')}
        />
        {err('title')}
      </div>

      <div className={`rv-field ${errors.body ? 'has-error' : ''}`} data-field="body">
        <label htmlFor={fid('body')}>Your review</label>
        <textarea
          id={fid('body')}
          rows={7}
          value={form.body}
          maxLength={REVIEW_LIMITS.bodyMax}
          placeholder="What did you ship, how was the communication, and did it arrive as expected?"
          onChange={(e) => set('body', e.target.value)}
          aria-invalid={Boolean(errors.body)}
          aria-describedby={describedBy('body', true)}
        />
        <div className="rv-field-foot">
          <span id={fid('body-hint')} className="rv-hint">At least {REVIEW_LIMITS.bodyMin} characters</span>
          <span className={`rv-counter ${form.body.trim().length >= REVIEW_LIMITS.bodyMin ? 'ok' : ''}`} aria-hidden="true">
            {form.body.trim().length} / {REVIEW_LIMITS.bodyMax}
          </span>
        </div>
        {err('body')}
      </div>

      {/* 3. About the shipment (optional) */}
      <div className="rv-form-grid">
        <div className={`rv-field ${errors.service ? 'has-error' : ''}`} data-field="service">
          <label htmlFor={fid('service')}>Which service did you use? <span className="rv-optional">Optional</span></label>
          <div className="rv-select-wrap">
            <select id={fid('service')} value={form.service} onChange={(e) => set('service', e.target.value)} aria-describedby={describedBy('service')}>
              <option value="">Not sure</option>
              {REVIEW_SERVICES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            <ChevronDown size={16} aria-hidden="true" />
          </div>
          {err('service')}
        </div>
        <div className={`rv-field ${errors.experienceDate ? 'has-error' : ''}`} data-field="experienceDate">
          <label htmlFor={fid('experienceDate')}>Date of experience <span className="rv-optional">Optional</span></label>
          <input
            id={fid('experienceDate')}
            type="date"
            value={form.experienceDate}
            max={todayIso()}
            onChange={(e) => set('experienceDate', e.target.value)}
            aria-invalid={Boolean(errors.experienceDate)}
            aria-describedby={describedBy('experienceDate')}
          />
          {err('experienceDate')}
        </div>
      </div>

      <div className={`rv-field ${errors.trackingNumber ? 'has-error' : ''}`} data-field="trackingNumber">
        <label htmlFor={fid('trackingNumber')}>Tracking ID <span className="rv-optional">Optional</span></label>
        <input
          id={fid('trackingNumber')}
          type="text"
          className="rv-mono-input"
          value={form.trackingNumber}
          placeholder={TRACKING_ID_EXAMPLE}
          maxLength={20}
          autoCapitalize="characters"
          spellCheck={false}
          onChange={(e) => set('trackingNumber', e.target.value.toUpperCase())}
          aria-invalid={Boolean(errors.trackingNumber)}
          aria-describedby={describedBy('trackingNumber', true)}
        />
        <span id={fid('trackingNumber-hint')} className="rv-hint">Helps us confirm your shipment. It's never shown publicly.</span>
        {err('trackingNumber')}
      </div>

      {/* 4. About you */}
      <div className="rv-form-grid">
        <div className={`rv-field ${errors.name ? 'has-error' : ''}`} data-field="name">
          <label htmlFor={fid('name')}>Your name</label>
          <input
            id={fid('name')}
            type="text"
            autoComplete="name"
            value={form.name}
            maxLength={REVIEW_LIMITS.nameMax}
            onChange={(e) => set('name', e.target.value)}
            aria-invalid={Boolean(errors.name)}
            aria-describedby={describedBy('name', true)}
          />
          <span id={fid('name-hint')} className="rv-hint">We show your first name and the initial of your last name, e.g. "Amara O."</span>
          {err('name')}
        </div>
        <div className={`rv-field ${errors.email ? 'has-error' : ''}`} data-field="email">
          <label htmlFor={fid('email')}>Email address</label>
          <input
            id={fid('email')}
            type="email"
            autoComplete="email"
            value={form.email}
            maxLength={REVIEW_LIMITS.emailMax}
            onChange={(e) => set('email', e.target.value)}
            aria-invalid={Boolean(errors.email)}
            aria-describedby={describedBy('email', true)}
          />
          <span id={fid('email-hint')} className="rv-hint">Only our team sees this. We use it only if we need to check your review.</span>
          {err('email')}
        </div>
      </div>

      <div className={`rv-field ${errors.countryCode ? 'has-error' : ''}`} data-field="countryCode">
        <label htmlFor={fid('country')}>Country</label>
        <CountrySelect id={fid('country')} value={form.countryCode} onChange={(code) => set('countryCode', code)} required />
        {err('countryCode')}
      </div>

      {/* Honeypot: hidden from people and assistive technology. */}
      <div className="rv-hp" aria-hidden="true">
        <label htmlFor={fid('website')}>Website</label>
        <input id={fid('website')} type="text" tabIndex={-1} autoComplete="off" value={form.website} onChange={(e) => set('website', e.target.value)} />
      </div>

      <div className={`rv-field rv-consent ${errors.consent ? 'has-error' : ''}`} data-field="consent">
        <label className="rv-check">
          <input
            type="checkbox"
            checked={form.consent}
            onChange={(e) => set('consent', e.target.checked)}
            aria-invalid={Boolean(errors.consent)}
            aria-describedby={describedBy('consent')}
          />
          <span>
            I confirm this review is about my own experience, that I haven't been paid or offered anything to write it, and I agree to {COMPANY} publishing it with my first name, last initial and country.
          </span>
        </label>
        {err('consent')}
        <p className="rv-privacy-line">
          How we handle your data:{' '}
          <a href="#/legal/privacy" onClick={(e) => { e.preventDefault(); onNavigate?.('legal', 'privacy'); }}>Privacy Policy</a>
        </p>
      </div>

      {formError && (
        <div className="rv-form-alert" role="alert">
          <AlertTriangle size={16} aria-hidden="true" />
          <span>{formError}</span>
        </div>
      )}

      <button type="submit" className="rv-submit" disabled={submitting}>
        {submitting ? 'Submitting…' : 'Submit review'}
      </button>
    </form>
  );
};

// ---------------------------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------------------------
interface ReviewsPageProps {
  view?: 'list' | 'write';
  onNavigate?: (page: string, param?: string) => void;
}

const EMPTY_SUMMARY: ReviewSummary = { count: 0, average: 0, counts: [0, 0, 0, 0, 0] };

export const ReviewsPage: React.FC<ReviewsPageProps> = ({ view = 'list', onNavigate }) => {
  const [sort, setSort] = useState<ReviewSort>('recent');
  const [ratingFilter, setRatingFilter] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [reviews, setReviews] = useState<PublicReview[]>([]);
  const [total, setTotal] = useState(0);
  const [summary, setSummary] = useState<ReviewSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  // Design mockup (CONTENT §14.7): development builds only, and only while there are no real
  // published reviews. `import.meta.env.DEV` is false in production, so the build drops this.
  const [samples, setSamples] = useState<PublicReview[] | null>(null);
  useEffect(() => {
    if (import.meta.env.DEV) {
      import('../data/reviewSamples').then((m) => setSamples(m.SAMPLE_REVIEWS)).catch(() => {});
    }
  }, []);

  const load = useCallback(async (nextPage: number) => {
    setLoading(true);
    setError(false);
    try {
      const data = await api.getPublicReviews({ page: nextPage, pageSize: PAGE_SIZE, rating: ratingFilter, sort });
      setReviews((prev) => (nextPage === 1 ? data.reviews : [...prev, ...data.reviews]));
      setTotal(data.total);
      setSummary(data.summary);
      setPage(nextPage);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [ratingFilter, sort]);

  useEffect(() => {
    if (view === 'list') load(1);
  }, [view, load]);

  const usingSamples = Boolean(samples && samples.length && summary && summary.count === 0);

  const sampleView = useMemo(() => {
    if (!usingSamples || !samples) return null;
    const filtered = samples.filter((r) => !ratingFilter || r.rating === ratingFilter);
    const sorted = [...filtered].sort((a, b) =>
      sort === 'highest' ? b.rating - a.rating || b.publishedAt.localeCompare(a.publishedAt)
        : sort === 'lowest' ? a.rating - b.rating || b.publishedAt.localeCompare(a.publishedAt)
          : b.publishedAt.localeCompare(a.publishedAt));
    return { reviews: sorted, total: sorted.length, summary: summarizeRatings(samples.map((r) => r.rating)) };
  }, [usingSamples, samples, ratingFilter, sort]);

  const shownSummary = sampleView?.summary ?? summary ?? EMPTY_SUMMARY;
  const shownReviews = sampleView?.reviews ?? reviews;
  const shownTotal = sampleView?.total ?? total;
  const hasScore = shownSummary.count >= MIN_REVIEWS_FOR_SCORE;

  const goWrite = () => onNavigate?.('reviews', 'write');
  const goList = () => onNavigate?.('reviews');

  const changeFilter = (r: number | null) => {
    setRatingFilter(r);
    setPage(1);
  };

  if (view === 'write') {
    return (
      <div className="ngf-page-reviews">
        <section className="rv-hero rv-hero-compact">
          <div className="ngf-container-wide rv-hero-inner">
            <button type="button" className="rv-back" onClick={goList}>
              <ArrowLeft size={16} aria-hidden="true" /> {COMPANY_SHORT} reviews
            </button>
            <h1 className="rv-title">Write a review</h1>
            <p className="rv-lead">Tell us and other customers about your experience. Our team reads every review before it's published.</p>
          </div>
        </section>
        <div className="ngf-container-wide rv-layout rv-layout-write">
          <div className="rv-main">
            <ReviewForm onBack={goList} onNavigate={onNavigate} />
          </div>
          <aside className="rv-sidebar">
            <HowReviewsWork />
          </aside>
        </div>
      </div>
    );
  }

  const ready = summary !== null;

  return (
    <div className="ngf-page-reviews">
      {/* 1. Summary band (CONTENT §14.2) */}
      <section className="rv-hero" aria-labelledby="rv-page-title">
        <div className="ngf-container-wide rv-hero-inner rv-hero-split">
          <div className="rv-hero-score">
            <span className="rv-eyebrow">Customer reviews</span>
            <h1 id="rv-page-title" className="rv-title">{COMPANY} reviews</h1>
            {!ready ? (
              <div className="rv-score-skeleton" aria-hidden="true" />
            ) : hasScore ? (
              <div className="rv-score">
                <span className="rv-score-num">{shownSummary.average.toFixed(1)}</span>
                <div className="rv-score-detail">
                  <div className="rv-score-row">
                    <StarRating value={shownSummary.average} size="lg" label={`Rated ${shownSummary.average.toFixed(1)} out of 5`} />
                    <span className="rv-score-word">{ratingWord(shownSummary.average)}</span>
                  </div>
                  <span className="rv-score-count">Based on {shownSummary.count} reviews</span>
                </div>
              </div>
            ) : (
              <div className="rv-score rv-score-none">
                <StarRating value={0} size="lg" label="No overall rating yet" />
                <div className="rv-score-detail">
                  <strong>Not enough reviews for an overall rating yet</strong>
                  <span className="rv-score-count">We show an overall score once at least three customers have reviewed us.</span>
                </div>
              </div>
            )}
          </div>
          <div className="rv-cta-card">
            <span className="rv-cta-icon"><PenLine size={22} aria-hidden="true" /></span>
            <p>Shipped with us? Tell other customers how it went.</p>
            <button type="button" className="rv-cta-btn" onClick={goWrite}>Write a review</button>
          </div>
        </div>
      </section>

      {import.meta.env.DEV && usingSamples && (
        <div className="ngf-container-wide">
          <div className="rv-sample-banner" role="note">
            <AlertTriangle size={16} aria-hidden="true" />
            <span><strong>Design mockup.</strong> The reviews marked SAMPLE are invented and appear only in local development. They are not in the production build. Delete <code>src/data/reviewSamples.ts</code> before launch.</span>
          </div>
        </div>
      )}

      {/* 2. Body: sidebar + list */}
      <div className="ngf-container-wide rv-layout">
        <aside className="rv-sidebar">
          <RatingBreakdown summary={shownSummary} active={ratingFilter} onSelect={changeFilter} />
          <HowReviewsWork />
        </aside>

        <div className="rv-main">
          <div className="rv-toolbar">
            <div className="rv-toolbar-left">
              <strong className="rv-toolbar-count">{shownTotal} {shownTotal === 1 ? 'review' : 'reviews'}</strong>
              {ratingFilter && (
                <span className="rv-chip">
                  {ratingFilter} {ratingFilter === 1 ? 'star' : 'stars'}
                  <button type="button" onClick={() => changeFilter(null)} aria-label="Clear filter"><X size={13} /></button>
                </span>
              )}
            </div>
            <label className="rv-sort">
              <span>Sort by</span>
              <div className="rv-select-wrap">
                <select value={sort} onChange={(e) => { setSort(e.target.value as ReviewSort); setPage(1); }}>
                  {SORT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
                <ChevronDown size={15} aria-hidden="true" />
              </div>
            </label>
          </div>

          {error && (
            <div className="rv-state rv-state-error" role="alert">
              <AlertTriangle size={26} aria-hidden="true" />
              <p>We couldn't load reviews just now. Please try again in a moment.</p>
              <button type="button" className="ngf-btn-secondary" onClick={() => load(1)}>
                <RefreshCw size={15} aria-hidden="true" /> Try again
              </button>
            </div>
          )}

          {!error && !ready && (
            <div className="rv-list" aria-busy="true">
              {[0, 1, 2].map((i) => <div key={i} className="rv-card rv-card-skeleton" aria-hidden="true" />)}
            </div>
          )}

          {!error && ready && shownReviews.length === 0 && !loading && (
            ratingFilter ? (
              <div className="rv-state">
                <p>No {ratingFilter}-star reviews yet.</p>
                <button type="button" className="ngf-btn-secondary" onClick={() => changeFilter(null)}>Clear filter</button>
              </div>
            ) : (
              <div className="rv-state rv-state-empty">
                <span className="rv-state-icon"><MessageSquareQuote size={28} aria-hidden="true" /></span>
                <h2>Be the first to review us</h2>
                <p>Your review helps other shippers choose with confidence.</p>
                <button type="button" className="rv-cta-btn" onClick={goWrite}>Write a review</button>
              </div>
            )
          )}

          {!error && shownReviews.length > 0 && (
            <div className="rv-list" aria-busy={loading}>
              {shownReviews.map((r, i) => <ReviewCard key={r.id} review={r} index={i % PAGE_SIZE} />)}
            </div>
          )}

          {!error && !sampleView && reviews.length < total && (
            <div className="rv-more">
              <button type="button" className="ngf-btn-secondary" onClick={() => load(page + 1)} disabled={loading}>
                {loading ? 'Loading…' : 'Show more reviews'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
