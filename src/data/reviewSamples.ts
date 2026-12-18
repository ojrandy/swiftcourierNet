// DESIGN MOCKUP ONLY: DELETE BEFORE LAUNCH (CONTENT.md §14.7, tracker R.7).
//
// Five invented reviews so the owner can approve the Reviews page layout. ReviewsPage loads this
// file only when import.meta.env.DEV is true (`npm run dev`), so the production build never
// contains it. Every review carries `sample: true` and shows a SAMPLE tag. These are not
// customers and must never be stored in the database or shown on the live site.
import { COMPANY_SHORT } from '../config/brand';
import type { PublicReview } from '../shared/reviews';

export const SAMPLE_REVIEWS: PublicReview[] = [
  {
    id: 'SAMPLE-1',
    sample: true,
    rating: 5,
    title: 'Signed contracts arrived before our deadline',
    body:
      'I needed signed contracts in Toronto for a closing meeting and was nervous about customs. The coordinator told me exactly which papers to include, the tracking updated at every hand-off, and the envelope was signed for the morning before my deadline. I will use ' +
      `${COMPANY_SHORT} again for anything time-sensitive.`,
    displayName: 'Amara O.',
    countryCode: 'NG',
    service: 'Priority Express Courier',
    experienceDate: '2026-11-18',
    verified: true,
    publishedAt: '2026-12-09T10:24:00.000Z',
  },
  {
    id: 'SAMPLE-2',
    sample: true,
    rating: 5,
    title: 'Our family car was handled with real care',
    body:
      'We shipped our family car to Dubai for a two-year posting. Photos were taken at collection, the export paperwork was prepared with us step by step, and the car arrived without a scratch.\n\nBeing able to see each milestone, including the port and the customs release, took a lot of stress out of the move.',
    displayName: 'Daniel K.',
    countryCode: 'DE',
    service: 'Vehicle Shipping & Transport',
    experienceDate: '2026-10-27',
    verified: true,
    publishedAt: '2026-12-04T15:02:00.000Z',
  },
  {
    id: 'SAMPLE-3',
    sample: true,
    rating: 4,
    title: 'Reliable monthly freight, one invoicing slip',
    body:
      'We move pallets of textile samples from Chennai to Rotterdam every month on the scheduled freight service. Departures have been on time and the piece-level labels make receiving easy for our warehouse. One invoice arrived in the wrong currency, but it was corrected the same day once we asked. Four stars only because of that.',
    displayName: 'Priya S.',
    countryCode: 'IN',
    service: 'Scheduled Freight & Linehaul',
    experienceDate: '2026-11-02',
    verified: true,
    publishedAt: '2026-11-28T08:41:00.000Z',
    reply: {
      body:
        'Thank you, Priya. We are glad the monthly departures are working well for your team. You are right about the invoice, and we have added a currency check before invoices are sent.',
      at: '2026-11-29T09:15:00.000Z',
    },
  },
  {
    id: 'SAMPLE-4',
    sample: true,
    rating: 5,
    title: 'Every hand-off recorded, exactly as promised',
    body:
      'I had to send a watch collection from São Paulo to Zurich for an auction and wanted every hand-off recorded. The sealed packaging, the seal number on the paperwork and the signed proof of delivery gave our insurer exactly what it needed. Communication was clear from start to finish.',
    displayName: 'Sofia M.',
    countryCode: 'BR',
    service: 'Secure Vault & High-Value',
    experienceDate: '2026-10-14',
    verified: false,
    publishedAt: '2026-11-21T17:36:00.000Z',
  },
  {
    id: 'SAMPLE-5',
    sample: true,
    rating: 3,
    title: 'Arrived safely, but customs paperwork caught me out',
    body:
      'The parcel reached Nairobi in perfect condition and the support team answered my emails quickly. It was held at customs for two extra days because of a missing invoice detail, and I wish I had been told what was needed before it left London. Good service overall, but clearer guidance on customs paperwork would have made it five stars.',
    displayName: 'James T.',
    countryCode: 'GB',
    service: 'Priority Express Courier',
    experienceDate: '2026-11-06',
    verified: true,
    publishedAt: '2026-11-15T12:10:00.000Z',
    reply: {
      body:
        'Thank you for the honest feedback, James. We should have checked the commercial invoice with you before departure, and we have added that check to our export process. We are glad the parcel arrived safely.',
      at: '2026-11-16T08:05:00.000Z',
    },
  },
];
