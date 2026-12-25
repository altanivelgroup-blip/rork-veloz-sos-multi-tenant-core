import path from "path";

import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";

// Vercel supplies this environment flag at build time. Nitro is the only hosting runtime.
const onVercel = Boolean(process.env.VERCEL);

// Browser-safe values (they ship in the page either way), used when the Vercel project does not set them.
if (onVercel) {
  process.env.VITE_SUPABASE_URL ||= "https://zgyvncdmzmzsgbyqdpzr.supabase.co";
  process.env.VITE_SUPABASE_ANON_KEY ||= "sb_publishable_sc1hi3IJRCSHAzzGV5MMhA_fVIMVMjP";
  process.env.VITE_FIREBASE_API_KEY ||= "AIzaSyBtLMurMcgPjIns88gS54Dp1mzfco05Jfk";
  process.env.VITE_FIREBASE_APP_ID ||= "1:516870994246:web:87b4ac2753fa4f5707cd47";
}

export default defineConfig({
  server: {
    host: "::",
    port: 8080,
  },
  // tanstackStart() must come before react().
  plugins: [tanstackStart(), nitro(), react(), tailwindcss()],
  environments: {
    ssr: { build: { minify: true, rolldownOptions: { output: { keepNames: true } } } },
  },
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
      // Compatibility alias for legacy server imports; resolve to Node/Vercel, never Cloudflare.
      "cloudflare:workers": path.resolve(import.meta.dirname, "./src/server/vercel-env.ts"),
    },
  },
  // Expose both VITE_* (Vite default) and EXPO_PUBLIC_* (Rork's cross-platform
  // public-env convention, written by tools like getOrCreateAuthConfig).
  envPrefix: ["VITE_", "EXPO_PUBLIC_"],
});
