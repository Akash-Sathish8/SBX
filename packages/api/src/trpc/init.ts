import { initTRPC, TRPCError } from '@trpc/server';
import type { Context } from './context';

/**
 * Per-procedure response policy. `cache` carries the exact Cache-Control the
 * REST route used to send; procedures without it are treated as no-store, which
 * is the safe default for anything user-scoped.
 */
export interface Meta {
  cache?: string;
}

const t = initTRPC.context<Context>().meta<Meta>().create();

export const router = t.router;
export const mergeRouters = t.mergeRouters;
/** Server-side calls with no HTTP hop — used by web SSR loaders. */
export const createCallerFactory = t.createCallerFactory;

export const publicProcedure = t.procedure;

/** Replaces the `if (!user) return 401` repeated in every old handler. */
export const protectedProcedure = t.procedure.use(({ ctx, next }) => {
  if (!ctx.user) throw new TRPCError({ code: 'UNAUTHORIZED', message: 'Sign in to continue' });
  return next({ ctx: { ...ctx, user: ctx.user } });
});
