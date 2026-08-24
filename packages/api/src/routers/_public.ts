// Shared "public shape" mappers, ported verbatim from the REST handlers. These
// strip userId/email off authored content and attach the caller's vote state —
// the old routes did this, so procedures must too or clients lose mine/myVote.
import { OFFICIAL_USER_ID, type Review, type Tip } from '@sbx/db';

export function publicReview(r: Review, uid?: string, myVotes?: Record<string, number>) {
  return {
    id: r.id,
    scope: r.scope,
    targetId: r.targetId,
    gameId: r.gameId,
    rating: r.rating,
    author: r.author,
    avatar: r.avatar ?? null,
    body: r.body,
    createdAt: r.createdAt,
    up: r.up,
    down: r.down,
    myVote: myVotes?.[r.id] ?? 0,
    mine: !!uid && r.userId === uid,
    official: r.userId === OFFICIAL_USER_ID,
    verified: r.verified, // users.verified, joined by the query (admin-granted)
  };
}

export function publicTip(t: Tip, uid?: string, myVotes?: Record<string, number>) {
  return {
    id: t.id,
    scope: t.scope,
    targetId: t.targetId,
    section: t.section,
    title: t.title ?? null, // null on legacy tips that predate the field
    author: t.author,
    avatar: t.avatar ?? null,
    body: t.body,
    createdAt: t.createdAt,
    up: t.up,
    down: t.down,
    myVote: myVotes?.[t.id] ?? 0,
    mine: !!uid && t.userId === uid,
    official: t.userId === OFFICIAL_USER_ID,
    verified: t.verified, // users.verified, joined by the query (admin-granted)
  };
}
