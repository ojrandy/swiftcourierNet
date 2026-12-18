// Customer reviews (CONTENT.md §14). Shared by the server (public submit + admin routes) and the
// browser (Reviews page and admin Reviews view), so both apply the same rules and messages.
//
// Anyone can submit a review; nothing is public until an administrator publishes it. Reviews are
// never edited: an administrator can publish, hide, reject, mark verified or reply.
import { TRACKING_ID_EXAMPLE, TRACKING_PREFIX } from '../config/brand.js';
import { getCountry } from '../data/countries.js';
import { SERVICE_OPTIONS } from '../data/serviceOptions.js';
import { isValidTrackingId, normalizeTrackingInput } from './trackingId.js';

export const REVIEW_STATUSES = ['PENDING', 'PUBLISHED', 'HIDDEN', 'REJECTED'] as const;
export type ReviewStatus = typeof REVIEW_STATUSES[number];

export const REVIEW_LIMITS = {
  titleMax: 100,
  bodyMin: 40,
  bodyMax: 2000,
  nameMin: 2,
  nameMax: 60,
  emailMax: 200,
  replyMax: 1500,
} as const;

/** An overall score is shown only from this many published reviews (CONTENT §14.2). */
export const MIN_REVIEWS_FOR_SCORE = 3;

/** Rating words for 1–5 stars (CONTENT §14.2). Index 0 is unused. */
export const RATING_WORDS = ['', 'Very poor', 'Poor', 'Fair', 'Good', 'Excellent'] as const;

/** Reasons an administrator may reject a review (CONTENT §14.6). Never the rating itself. */
export const REJECTION_REASONS = [
  'Personal data',
  'Abusive or offensive',
  'Spam or advertising',
  'Not about our service',
  'Duplicate',
  'Not a genuine experience',
] as const;

/** Services a reviewer can pick: the Quote/Ship form names (src/data/serviceOptions.ts). */
export const REVIEW_SERVICES: string[] = SERVICE_OPTIONS.map((s) => s.name);

export const REVIEW_SORTS = ['recent', 'highest', 'lowest'] as const;
export type ReviewSort = typeof REVIEW_SORTS[number];

/** What the public site receives. No email, full name or tracking ID. */
export interface PublicReview {
  id: string;
  rating: number;
  title: string;
  body: string;
  displayName: string;
  countryCode: string;
  service?: string;
  experienceDate?: string;
  verified: boolean;
  publishedAt: string;
  reply?: { body: string; at: string };
  /** Design mockup only (src/data/reviewSamples.ts, development builds). Never set by the API. */
  sample?: boolean;
}

/** What the admin console receives. */
export interface AdminReview extends Omit<PublicReview, 'publishedAt'> {
  status: ReviewStatus;
  name: string;
  email: string;
  trackingNumber?: string;
  /** The tracking ID belongs to a shipment in the database (deleted ones excluded). */
  shipmentMatch: boolean;
  rejectionReason?: string;
  createdAt: string;
  reviewedAt?: string;
  publishedAt?: string;
}

export interface ReviewSummary {
  count: number;
  /** One decimal place; 0 when there are no reviews. */
  average: number;
  /** counts[0] = 1-star reviews … counts[4] = 5-star reviews. */
  counts: [number, number, number, number, number];
}

export interface PublicReviewPage {
  reviews: PublicReview[];
  /** Reviews matching the current filter. */
  total: number;
  summary: ReviewSummary;
}

export interface ReviewSubmission {
  rating: number;
  title: string;
  body: string;
  name: string;
  email: string;
  countryCode: string;
  service?: string;
  experienceDate?: string;
  trackingNumber?: string;
  consent: boolean;
  /** Honeypot: a hidden field people never fill in. */
  website?: string;
}

/** A submission that passed validateReviewSubmission, trimmed and normalised. */
export interface CleanReviewSubmission {
  rating: number;
  title: string;
  body: string;
  name: string;
  displayName: string;
  email: string;
  countryCode: string;
  service: string | null;
  experienceDate: string | null;
  trackingNumber: string | null;
}

export type ReviewField = 'rating' | 'title' | 'body' | 'name' | 'email' | 'countryCode' | 'service' | 'experienceDate' | 'trackingNumber' | 'consent';

/** Messages from CONTENT §14.5. */
export const REVIEW_MESSAGES: Record<ReviewField, string> = {
  rating: 'Please choose a star rating.',
  title: 'Please add a title.',
  body: `Your review needs at least ${REVIEW_LIMITS.bodyMin} characters.`,
  name: 'Please enter your name.',
  email: 'Please enter a valid email address.',
  countryCode: 'Please choose your country.',
  service: 'Please choose a service from the list.',
  experienceDate: "The date of experience can't be in the future.",
  trackingNumber: `Tracking IDs are 8 characters and start with ${TRACKING_PREFIX}, e.g. ${TRACKING_ID_EXAMPLE}.`,
  consent: 'Please confirm the statement above.',
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

// Collapses runs of spaces and tabs but keeps the reviewer's line breaks (at most one blank line).
const cleanText = (value: unknown, max: number) =>
  typeof value === 'string'
    ? value.replace(/\r\n?/g, '\n').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, max)
    : '';
const cleanLine = (value: unknown, max: number) =>
  typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '';

/** "amara  okafor" → "Amara O."; one word stays as it is ("Amara"). */
export function publicDisplayName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '';
  const cap = (w: string) => w.charAt(0).toLocaleUpperCase('en') + w.slice(1);
  const first = cap(parts[0]);
  if (parts.length === 1) return first;
  const last = parts[parts.length - 1];
  return `${first} ${last.charAt(0).toLocaleUpperCase('en')}.`;
}

/** Today as YYYY-MM-DD in UTC, plus `days`. */
function isoDay(now: Date, days = 0): string {
  return new Date(now.getTime() + days * 86_400_000).toISOString().slice(0, 10);
}

export function validateReviewSubmission(
  input: unknown,
  now: Date = new Date()
): { ok: true; value: CleanReviewSubmission } | { ok: false; fieldErrors: Partial<Record<ReviewField, string>> } {
  const body = input && typeof input === 'object' ? (input as Record<string, unknown>) : {};
  const errors: Partial<Record<ReviewField, string>> = {};

  const rating = Number(body.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) errors.rating = REVIEW_MESSAGES.rating;

  const title = cleanLine(body.title, REVIEW_LIMITS.titleMax);
  if (!title) errors.title = REVIEW_MESSAGES.title;

  const text = cleanText(body.body, REVIEW_LIMITS.bodyMax);
  if (text.length < REVIEW_LIMITS.bodyMin) errors.body = REVIEW_MESSAGES.body;

  const name = cleanLine(body.name, REVIEW_LIMITS.nameMax);
  if (name.length < REVIEW_LIMITS.nameMin) errors.name = REVIEW_MESSAGES.name;

  const email = cleanLine(body.email, REVIEW_LIMITS.emailMax);
  if (!EMAIL_PATTERN.test(email)) errors.email = REVIEW_MESSAGES.email;

  const countryCode = cleanLine(body.countryCode, 2).toUpperCase();
  if (!getCountry(countryCode)) errors.countryCode = REVIEW_MESSAGES.countryCode;

  const serviceInput = cleanLine(body.service, 80);
  const service = serviceInput ? REVIEW_SERVICES.find((s) => s.toLowerCase() === serviceInput.toLowerCase()) : undefined;
  if (serviceInput && !service) errors.service = REVIEW_MESSAGES.service;

  // Optional. Allow one day ahead so a reviewer in a later time zone isn't refused.
  const dateInput = cleanLine(body.experienceDate, 10);
  if (dateInput) {
    // Round-trip check: JS dates roll impossible days over (2026-02-30 → 2026-03-02).
    const parsed = new Date(`${dateInput}T00:00:00Z`);
    const valid = DATE_PATTERN.test(dateInput) && !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === dateInput && dateInput >= '2000-01-01';
    if (!valid || dateInput > isoDay(now, 1)) errors.experienceDate = REVIEW_MESSAGES.experienceDate;
  }

  const trackingInput = typeof body.trackingNumber === 'string' ? body.trackingNumber : '';
  const trackingNumber = trackingInput.trim() ? normalizeTrackingInput(trackingInput) : '';
  if (trackingNumber && !isValidTrackingId(trackingNumber)) errors.trackingNumber = REVIEW_MESSAGES.trackingNumber;

  if (body.consent !== true) errors.consent = REVIEW_MESSAGES.consent;

  if (Object.keys(errors).length > 0) return { ok: false, fieldErrors: errors };
  return {
    ok: true,
    value: {
      rating,
      title,
      body: text,
      name,
      displayName: publicDisplayName(name),
      email,
      countryCode,
      service: service ?? null,
      experienceDate: dateInput || null,
      trackingNumber: trackingNumber || null,
    },
  };
}

/** Count, average (one decimal) and per-star counts for a list of ratings. */
export function summarizeRatings(ratings: number[]): ReviewSummary {
  const counts: ReviewSummary['counts'] = [0, 0, 0, 0, 0];
  let total = 0;
  for (const r of ratings) {
    if (Number.isInteger(r) && r >= 1 && r <= 5) {
      counts[r - 1]++;
      total += r;
    }
  }
  const count = counts.reduce((a, b) => a + b, 0);
  return { count, average: count ? Math.round((total / count) * 10) / 10 : 0, counts };
}

/** The rating word for an average, e.g. 4.4 → "Good", 4.5 → "Excellent". */
export function ratingWord(average: number): string {
  const rounded = Math.min(5, Math.max(1, Math.round(average)));
  return RATING_WORDS[rounded];
}

/** Country name for display, or the code if unknown. */
export function reviewCountryName(code: string): string {
  return getCountry(code)?.name || code;
}
