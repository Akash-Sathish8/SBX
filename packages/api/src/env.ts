// The Worker bindings THIS package reads. wrangler generates the full Env into
// apps/web/worker-configuration.d.ts, which is app-local and gitignored, so the
// package declares its own narrow view rather than casting `env` to any.
export interface ApiEnv {
  ANTHROPIC_API_KEY?: string;
}
