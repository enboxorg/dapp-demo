import path from "path";
import { readFileSync } from "fs";

//@ts-expect-error - no types available
import nodePolyfills from "vite-plugin-node-stdlib-browser";

import { VitePWA } from "vite-plugin-pwa";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Resolve installed @enbox/* versions statically at config-load time so
// we can expose them at the Settings/About panel via the
// `__ENBOX_VERSIONS__` compile-time define. This keeps the demo from
// pretending it's running against a different version than it actually
// bundles.
function readPkgVersion(pkg: string): string {
  try {
    const pkgPath = path.resolve(__dirname, "node_modules", pkg, "package.json");
    const json = JSON.parse(readFileSync(pkgPath, "utf8"));
    return json.version as string;
  } catch {
    return "unknown";
  }
}

const appPkg = JSON.parse(readFileSync(path.resolve(__dirname, "package.json"), "utf8"));

const enboxVersions = {
  app                   : appPkg.version,
  "@enbox/agent"        : readPkgVersion("@enbox/agent"),
  "@enbox/api"          : readPkgVersion("@enbox/api"),
  "@enbox/auth"         : readPkgVersion("@enbox/auth"),
  "@enbox/browser"      : readPkgVersion("@enbox/browser"),
  "@enbox/common"       : readPkgVersion("@enbox/common"),
  "@enbox/dwn-sdk-js"   : readPkgVersion("@enbox/dwn-sdk-js"),
  "@enbox/protocols"    : readPkgVersion("@enbox/protocols"),
};

// https://vitejs.dev/config/
export default defineConfig({
  base: '/',
  define: {
    global: "globalThis",
    __ENBOX_VERSIONS__: JSON.stringify(enboxVersions),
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
        name: "DWA Starter",
        short_name: "DWA",
        description: "A Decentralized Web Application template",
        theme_color: "#ffec19",
      },

      injectManifest: {
        maximumFileSizeToCacheInBytes: 5000000,
        globPatterns: ["**/*.{js,css,html,json,svg,png,ico}"],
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
