/**
 * Resolved @enbox/* package versions, captured at build time from the
 * installed `node_modules/@enbox/*\/package.json` files by the Vite
 * config's `define: { __ENBOX_VERSIONS__: ... }` injection.
 *
 * Surfaced by the Settings/About panel so testers can confirm the exact
 * published @enbox/* versions the demo is running against.
 */

// Provided by Vite `define` — see vite.config.ts.
declare const __ENBOX_VERSIONS__: EnboxVersionInfo;

export interface EnboxVersionInfo {
  /** dapp-demo app version from its own package.json */
  app: string;
  '@enbox/agent': string;
  '@enbox/api': string;
  '@enbox/auth': string;
  '@enbox/browser': string;
  '@enbox/common': string;
  '@enbox/dwn-sdk-js': string;
  '@enbox/protocols': string;
}

export const enboxVersions: EnboxVersionInfo = __ENBOX_VERSIONS__;
