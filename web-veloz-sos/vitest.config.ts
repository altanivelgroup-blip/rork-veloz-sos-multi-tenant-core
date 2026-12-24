import path from "path";

import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// Unit and component tests do not need the app's TanStack Start and Nitro build plugins.
export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    include: ["src/**/*.{test,spec}.{ts,tsx}"],
    exclude: ["src/**/*.browser.{test,spec}.{ts,tsx}"],
  },
  resolve: {
    alias: { "@": path.resolve(import.meta.dirname, "./src") },
  },
});
