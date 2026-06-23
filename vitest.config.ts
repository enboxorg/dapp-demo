import path from "path";

//@ts-expect-error - no types available
import nodePolyfills from "vite-plugin-node-stdlib-browser";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  define: {
    global: "globalThis",
  },
  plugins: [
    nodePolyfills(),
    react(),
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  test: {
    clearMocks: true,
    environment: "happy-dom",
    restoreMocks: true,
    setupFiles: "./src/test/setup.ts",
  },
});
