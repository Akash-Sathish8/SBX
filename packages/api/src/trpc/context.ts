// The context SHAPE lives here; the Worker app BUILDS it. That split is what
// keeps this package free of Better Auth and of apps/web's static assets —
// packages/api never imports either, it just declares what it needs handed in.

/** Mirrors what the app's getUserFromRequest() resolves a session down to. */
export interface AuthUser {
  id: string;
  email: string;
  username: string | null;
}

export interface Context {
  /** Signed-in fan, or null. protectedProcedure turns null into UNAUTHORIZED. */
  user: AuthUser | null;
  /**
   * Stable vote identity. The signed-in user id when there is one, otherwise
   * `anon:<id>` from the sbx_anon cookie, so signed-out votes still get one
   * vote per device. The app resolves this because it owns the cookie.
   */
  voter: string;
  request: Request;
  /**
   * Headers on the outgoing response. A procedure returns a value rather than a
   * Response, so this is the ONLY way to set a cookie — the anon voter path
   * depends on it.
   */
  resHeaders: Headers;
}
