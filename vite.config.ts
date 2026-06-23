import path from "path";

//@ts-expect-error - no types available
import nodePolyfills from "vite-plugin-node-stdlib-browser";

import { VitePWA } from "vite-plugin-pwa";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// https://vitejs.dev/config/
export default defineConfig({
  base: '/',
  define: {
    global: "globalThis",
  },
  plugins: [
    nodePolyfills(),
    react(),
    VitePWA({
      strategies: "injectManifest",
      srcDir: "src",
      filename: "sw.ts",
      registerType: "prompt",
      injectRegister: "auto",

      pwaAssets: {
        disabled: false,
        config: true,
      },

      manifest: {
        name: "Enbox Focus Boards",
        short_name: "Focus Boards",
        description: "An Enbox DApp example for profile, social graph, and shared task boards",
        theme_color: "#66c2ff",
      },

      injectManifest: {
        maximumFileSizeToCacheInBytes: 5000000,
        globPatterns: ["**/*.{js,css,html,json,svg,png,ico}"],
        rollupFormat: "iife",
        buildPlugins: {
          rollup: [
            {
              name: "sw-process-shim",
              renderChunk(code: string) {
                const shim = 'if(typeof process==="undefined"){self.process={env:{},browser:true,emitWarning:function(){}};};\n';
                return { code: shim + code, map: null };
              },
            },
          ],
        },
      },

      devOptions: {
        enabled: true,
        navigateFallback: "index.html",
        suppressWarnings: false,
        type: "module",
      },
    }),
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
