import { Router, Request, Response } from 'express';
import { db } from '../db.js';
import { requireAdminAuth } from '../middleware/auth.js';
import { reviewLimiter } from '../middleware/rateLimit.js';
import { generateReference } from '../../src/shared/references.js';
import {
  REJECTION_REASONS,
  REVIEW_LIMITS,
  REVIEW_SORTS,
  REVIEW_STATUSES,
  summarizeRatings,
  validateReviewSubmission,
  type AdminReview,
  type PublicReview,
  type ReviewSort,
  type ReviewStatus,
} from '../../src/shared/reviews.js';

// Customer reviews (CONTENT.md §14). Mounted at /api/reviews.
//   Public:  GET /           published reviews, a page at a time, with the rating summary
//            POST /          a new review (rate-limited); always stored as PENDING
//   Admin:   GET /admin      every review with its private fields
//            PATCH /admin/:id   status, verified flag, company reply
//            DELETE /admin/:id  permanent delete
export const reviewsRouter = Router();

const PAGE_SIZE_DEFAULT = 10;
const PAGE_SIZE_MAX = 20;

const iso = (ts: unknown) => (typeof ts === 'number' ? new Date(ts).toISOString() : undefined);

function toPublic(row: any): PublicReview {
  return {
    id: row.id,
    rating: row.rating,
    title: row.title,
    body: row.body,
    displayName: row.display_name,
    countryCode: row.country_code,
    service: row.service || undefined,
    experienceDate: row.experience_date || undefined,
    verified: row.verified === 1,
    publishedAt: iso(row.published_at_ts) || iso(row.created_at_ts)!,
    reply: row.reply_body ? { body: row.reply_body, at: iso(row.reply_at_ts)! } : undefined,
  };
}

// Prepared per call: the router is imported before initDatabase() creates the tables.
const shipmentExists = (trackingNumber: string) =>
  Boolean(db.prepare('SELECT 1 FROM shipments WHERE tracking_number = ? AND deleted_at_ts IS NULL').get(trackingNumber));

function toAdmin(row: any): AdminReview {
  const { publishedAt, ...pub } = toPublic(row);
  return {
    ...pub,
    status: row.status,
    name: row.name,
    email: row.email,
    trackingNumber: row.tracking_number || undefined,
    shipmentMatch: row.tracking_number ? shipmentExists(row.tracking_number) : false,
    rejectionReason: row.rejection_reason || undefined,
    createdAt: iso(row.created_at_ts)!,
    reviewedAt: iso(row.reviewed_at_ts),
    publishedAt: iso(row.published_at_ts),
  };
}

const ORDER_BY: Record<ReviewSort, string> = {
  recent: 'published_at_ts DESC, created_at_ts DESC',
  highest: 'rating DESC, published_at_ts DESC',
  lowest: 'rating ASC, published_at_ts DESC',
};

// GET /api/reviews?page=1&pageSize=10&rating=5&sort=recent — published reviews only, safe fields only.
reviewsRouter.get('/', (req: Request, res: Response) => {
  try {
    const page = Math.max(1, Math.floor(Number(req.query.page)) || 1);
    const pageSize = Math.min(PAGE_SIZE_MAX, Math.max(1, Math.floor(Number(req.query.pageSize)) || PAGE_SIZE_DEFAULT));
    const ratingParam = Number(req.query.rating);
    const rating = Number.isInteger(ratingParam) && ratingParam >= 1 && ratingParam <= 5 ? ratingParam : null;
    const sort: ReviewSort = (REVIEW_SORTS as readonly string[]).includes(String(req.query.sort)) ? (req.query.sort as ReviewSort) : 'recent';

    const ratings = (db.prepare("SELECT rating FROM reviews WHERE status = 'PUBLISHED'").all() as { rating: number }[]).map((r) => r.rating);
    const summary = summarizeRatings(ratings);

    const where = rating ? "status = 'PUBLISHED' AND rating = ?" : "status = 'PUBLISHED'";
    const args = rating ? [rating] : [];
    const total = (db.prepare(`SELECT COUNT(*) AS n FROM reviews WHERE ${where}`).get(...args) as { n: number }).n;
    const rows = db
      .prepare(`SELECT * FROM reviews WHERE ${where} ORDER BY ${ORDER_BY[sort]} LIMIT ? OFFSET ?`)
      .all(...args, pageSize, (page - 1) * pageSize);

    res.json({ success: true, data: { reviews: rows.map(toPublic), total, summary } });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/reviews — the Reviews page form. Public, rate-limited, always PENDING.
reviewsRouter.post('/', reviewLimiter, (req: Request, res: Response) => {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    // Honeypot filled in: answer as if it worked, store nothing.
    if (typeof body.website === 'string' && body.website.trim()) {
      return res.status(201).json({ success: true, data: { id: generateReference('review') } });
    }

    const result = validateReviewSubmission(body);
    if (!result.ok) {
      return res.status(400).json({ success: false, error: 'Please check the highlighted fields.', fieldErrors: result.fieldErrors });
    }
    const r = result.value;

    const exists = db.prepare('SELECT 1 FROM reviews WHERE id = ?');
    let id = generateReference('review');
    for (let i = 0; i < 5 && exists.get(id); i++) id = generateReference('review');

    const now = Date.now();
    db.prepare(`
      INSERT INTO reviews (
        id, status, rating, title, body, name, display_name, email, country_code, service,
        experience_date, tracking_number, verified, consent_at_ts, created_at_ts
      ) VALUES (?, 'PENDING', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
    `).run(id, r.rating, r.title, r.body, r.name, r.displayName, r.email, r.countryCode, r.service,
      r.experienceDate, r.trackingNumber, now, now);

    res.status(201).json({ success: true, data: { id } });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/reviews/admin — every review, newest first.
reviewsRouter.get('/admin', requireAdminAuth, (req: Request, res: Response) => {
  try {
    const rows = db.prepare('SELECT * FROM reviews ORDER BY created_at_ts DESC').all();
    res.json({ success: true, count: rows.length, data: rows.map(toAdmin) });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// PATCH /api/reviews/admin/:id — any of { status, rejectionReason, verified, reply }.
// The reviewer's own text is never changed here.
reviewsRouter.patch('/admin/:id', requireAdminAuth, (req: Request, res: Response) => {
  try {
    const { id } = req.params as { id: string };
    const row = db.prepare('SELECT * FROM reviews WHERE id = ?').get(id) as any;
    if (!row) return res.status(404).json({ success: false, error: `Review ${id} not found` });

    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const now = Date.now();
    const sets: string[] = [];
    const args: (string | number | null)[] = [];

    if (body.status !== undefined) {
      const status = body.status as ReviewStatus;
      if (!(REVIEW_STATUSES as readonly string[]).includes(status)) {
        return res.status(400).json({ success: false, error: `Invalid review status: ${body.status}` });
      }
      let reason: string | null = null;
      if (status === 'REJECTED') {
        if (!(REJECTION_REASONS as readonly string[]).includes(body.rejectionReason)) {
          return res.status(400).json({ success: false, error: 'Choose a reason for rejecting this review.' });
        }
        reason = body.rejectionReason;
      }
      sets.push('status = ?', 'rejection_reason = ?', 'reviewed_at_ts = ?');
      args.push(status, reason, now);
      // The public date is the first time it was published; re-publishing after a hide keeps it.
      if (status === 'PUBLISHED' && !row.published_at_ts) {
        sets.push('published_at_ts = ?');
        args.push(now);
      }
    }

    if (body.verified !== undefined) {
      if (typeof body.verified !== 'boolean') {
        return res.status(400).json({ success: false, error: 'verified must be true or false.' });
      }
      sets.push('verified = ?');
      args.push(body.verified ? 1 : 0);
    }

    if (body.reply !== undefined) {
      if (body.reply !== null && typeof body.reply !== 'string') {
        return res.status(400).json({ success: false, error: 'reply must be text or null.' });
      }
      const reply = typeof body.reply === 'string' ? body.reply.replace(/\r\n?/g, '\n').trim() : '';
      if (reply.length > REVIEW_LIMITS.replyMax) {
        return res.status(400).json({ success: false, error: `Keep the reply under ${REVIEW_LIMITS.replyMax} characters.` });
      }
      sets.push('reply_body = ?', 'reply_at_ts = ?');
      args.push(reply || null, reply ? now : null);
    }

    if (sets.length === 0) {
      return res.status(400).json({ success: false, error: 'Nothing to update.' });
    }
    db.prepare(`UPDATE reviews SET ${sets.join(', ')} WHERE id = ?`).run(...args, id);
    const updated = db.prepare('SELECT * FROM reviews WHERE id = ?').get(id);
    res.json({ success: true, data: toAdmin(updated) });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// DELETE /api/reviews/admin/:id — permanent, e.g. when a reviewer asks for their review to be removed.
reviewsRouter.delete('/admin/:id', requireAdminAuth, (req: Request, res: Response) => {
  try {
    const { id } = req.params as { id: string };
    const result = db.prepare('DELETE FROM reviews WHERE id = ?').run(id);
    if (result.changes === 0) return res.status(404).json({ success: false, error: `Review ${id} not found` });
    res.json({ success: true, data: { id } });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});
