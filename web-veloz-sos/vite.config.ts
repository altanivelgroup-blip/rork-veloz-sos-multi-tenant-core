import path from "path";

import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";

// Vercel sets VERCEL during its builds. Everywhere else (rork.app) builds a Cloudflare Worker.
const onVercel = Boolean(process.env.VERCEL);

// Browser-safe values (they ship in the page either way), used when the Vercel project does not set them.
if (onVercel) {
  process.env.VITE_SUPABASE_URL ||= "https://zgyvncdmzmzsgbyqdpzr.supabase.co";
  process.env.VITE_SUPABASE_ANON_KEY ||= "sb_publishable_sc1hi3IJRCSHAzzGV5MMhA_fVIMVMjP";
  process.env.VITE_FIREBASE_API_KEY ||= "AIzaSyBtLMurMcgPjIns88gS54Dp1mzfco05Jfk";
  process.env.VITE_FIREBASE_APP_ID ||= "1:516870994246:web:87b4ac2753fa4f5707cd47";
}

// https://tanstack.com/start/latest/docs/framework/react/guide/hosting#cloudflare-workers
export default defineConfig({
  server: {
    host: "::",
    port: 8080,
  },
  // tanstackStart() must come before react().
  plugins: onVercel
    ? [tanstackStart(), nitro(), react(), tailwindcss()]
    : [cloudflare({ viteEnvironment: { name: "ssr" } }), tanstackStart(), react(), tailwindcss()],
  environments: {
    ssr: { build: { minify: true, rolldownOptions: { output: { keepNames: true } } } },
  },
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
      ...(onVercel ? { "cloudflare:workers": path.resolve(import.meta.dirname, "./src/server/vercel-env.ts") } : {}),
    },
  },
  // Expose both VITE_* (Vite default) and EXPO_PUBLIC_* (Rork's cross-platform
  // public-env convention, written by tools like getOrCreateAuthConfig).
  envPrefix: ["VITE_", "EXPO_PUBLIC_"],
});
