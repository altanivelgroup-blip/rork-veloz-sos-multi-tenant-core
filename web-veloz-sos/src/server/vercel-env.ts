// Stands in for "cloudflare:workers" on Vercel builds (see vite.config.ts). Public values are baked in at
// build time; secrets come only from the Vercel project's environment variables.
export const env: Record<string, string | undefined> = {
  VITE_SUPABASE_URL: import.meta.env.VITE_SUPABASE_URL,
  VITE_SUPABASE_ANON_KEY: import.meta.env.VITE_SUPABASE_ANON_KEY,
  ...process.env,
};
