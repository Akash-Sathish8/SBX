// ↔ web src/lib/fieldPhotos.ts — KEEP IN SYNC (copied verbatim below the
// header). Field-report photos attached to fan reviews, keyed by venue id ->
// author username (lowercased). Static assets under the deployed site's
// /img/reports/ — absolutize every src through absUrl(). Photos are grouped
// by category (order here = display order); 'area' is the little yellow tag
// on each thumb.

export interface FieldPhoto {
  src: string;
  area: string;
  category: string;
}

export const FIELD_PHOTOS: Record<string, Record<string, FieldPhoto[]>> = {
  // Citi Field
  '209': {
    robby: [
      { src: '/img/reports/citi/robby/r01.jpg', area: 'Food', category: 'Food' },
      { src: '/img/reports/citi/robby/r25.jpg', area: 'Food', category: 'Food' },
      { src: '/img/reports/citi/robby/r26.jpg', area: 'Food', category: 'Food' },
      { src: '/img/reports/citi/robby/r30.jpg', area: 'Food', category: 'Food' },
      { src: '/img/reports/citi/robby/r33.jpg', area: 'Food', category: 'Food' },
      { src: '/img/reports/citi/robby/r34.jpg', area: 'Food', category: 'Food' },
      { src: '/img/reports/citi/robby/r38.jpg', area: 'Menus', category: 'Food' },
      { src: '/img/reports/citi/robby/r10.jpg', area: '100 Level', category: 'Views' },
      { src: '/img/reports/citi/robby/r40.jpg', area: '300 Level', category: 'Views' },
      { src: '/img/reports/citi/robby/r56.jpg', area: '400 Level', category: 'Views' },
      { src: '/img/reports/citi/robby/r02.jpg', area: 'Concourse', category: 'Stadium' },
      { src: '/img/reports/citi/robby/r12.jpg', area: 'Concourse', category: 'Stadium' },
      { src: '/img/reports/citi/robby/r14.jpg', area: 'Concourse', category: 'Stadium' },
      { src: '/img/reports/citi/robby/r15.jpg', area: 'Concourse', category: 'Stadium' },
      { src: '/img/reports/citi/robby/r17.jpg', area: 'Concourse', category: 'Stadium' },
      { src: '/img/reports/citi/robby/r18.jpg', area: 'Concourse', category: 'Stadium' },
      { src: '/img/reports/citi/robby/r19.jpg', area: 'Concourse', category: 'Stadium' },
      { src: '/img/reports/citi/robby/r20.jpg', area: 'Concourse', category: 'Stadium' },
      { src: '/img/reports/citi/robby/r04.jpg', area: 'Team Store', category: 'Stadium' },
      { src: '/img/reports/citi/robby/r63.jpg', area: 'Team Store', category: 'Stadium' },
      { src: '/img/reports/citi/robby/r59.jpg', area: 'Outside', category: 'Stadium' },
      { src: '/img/reports/citi/robby/r44.jpg', area: 'Heineken Lounge', category: 'Lounges' },
      { src: '/img/reports/citi/robby/r45.jpg', area: 'Heineken Lounge', category: 'Lounges' },
      { src: '/img/reports/citi/robby/r49.jpg', area: 'Heineken Lounge', category: 'Lounges' },
      { src: '/img/reports/citi/robby/r51.jpg', area: 'Heineken Lounge', category: 'Lounges' },
      { src: '/img/reports/citi/robby/r57.jpg', area: 'Whiskey Club', category: 'Lounges' },
      { src: '/img/reports/citi/robby/r64.jpg', area: 'Freebie', category: 'Freebie' },
    ],
  },
};

// The single source of truth for the photo→author binding: a venue's field-report
// photos for one author (matched case-insensitively on the username). Events never
// carry photos, so event scope always returns null. Used by both the Reviews card
// and the WhatToKnow tip thumbnails.
export function photosForAuthor(scope: 'venue' | 'event', venueId: string, author: string): FieldPhoto[] | null {
  return (scope === 'venue' && FIELD_PHOTOS[venueId]?.[author.toLowerCase()]) || null;
}

// The one fan photo worthy of a hero background: a wide bowl/concourse shot
// ('Views', else 'Stadium') from any author's field report. Food/lounge
// closeups make bad heroes, so no further fallback — null means "no fan hero".
export function heroPhotoForVenue(venueId: string): FieldPhoto | null {
  const byAuthor = FIELD_PHOTOS[venueId];
  if (!byAuthor) return null;
  const all = Object.values(byAuthor).flat();
  return all.find(p => p.category === 'Views') ?? all.find(p => p.category === 'Stadium') ?? null;
}
