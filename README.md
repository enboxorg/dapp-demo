# Enbox DApp Demo

A research-preview Decentralized Web App built on the Enbox SDK stack.
It exercises the full onboarding flow against the hosted Enbox DWN on
Fly.io, including typed protocols, cross-protocol composition, and
delegated grants.

## Quick start

Requirements:

- [Bun](https://bun.sh) >= 1.0 (`curl -fsSL https://bun.sh/install | bash`)

```sh
bun install
bun dev
# → Vite serves the app on http://localhost:5173
```

Then:

1. Open [http://localhost:5173](http://localhost:5173).
2. Click **Connect** and choose **Create a new identity**.
3. Supply a **strong password** (≥12 characters) — the demo intentionally
   does NOT use the old `INSECURE_DEFAULT_PASSWORD` fallback.
4. Write down the 12-word BIP-39 recovery phrase when prompted.
5. The demo registers your DID against
   [`https://enbox-dwn.fly.dev`](https://enbox-dwn.fly.dev) via
   `provider-auth-v0`; you should see the DWN calls succeed in the
   Network tab.

## Scenarios

- **Home** — classic todos CRUD backed by the `Lists` protocol, with
  live local↔remote DWN sync.
- **Notes + Tags** — cross-protocol composition demo. Two protocols
  (`demo-notes` and `demo-tags`) linked via `uses` + `$ref`. Create a
  note, attach tags, then **prune** the note and observe the tags
  survive the cascade. This exercises the fix for
  [`#298`](https://github.com/enboxorg/enbox/issues/298).
- **Grants** — generate a second identity (the "delegate"), issue a
  `PermissionsGrant` authorizing delegated writes in the grants demo
  protocol, perform a delegated write, revoke the grant, and observe
  subsequent writes get rejected.
- **Settings / About** — surfaces the exact installed `@enbox/*`
  package versions, the default hosted DWN endpoint, and the sync
  interval the app is running with.

## Disconnect / reset

The in-app **Disconnect** button calls
`AuthManager.disconnect({ clearStorage: true })` and additionally wipes
`localStorage` and every `IndexedDB` database the app owns, then
triggers a hard reload. A subsequent visit lands on the Connect CTA
with no residual session state.

## Known limitations

> **Multi-party encrypted contexts may silently fail.**
> Context-key delivery to peers uses a fire-and-forget path that only
> logs a warning on failure — a peer may never be able to decrypt
> records in an encrypted context while the app appears successful.
> **This demo does not rely on multi-recipient encrypted flows.** If
> you build on this code path, track
> [`enbox/enbox#110`](https://github.com/enboxorg/enbox/issues/110).

Other constraints to be aware of for the research-preview build:

- The hosted Fly DWN accepts new tenants freely and does not currently
  garbage-collect test tenants. Keep the number of test registrations
  reasonable.
- Sync interval is set to `15s` (poll mode). Local→remote round-trip
  may take up to ~30s end-to-end under normal conditions.

## Hosted DWN endpoint

The demo defaults to the research-preview hosted DWN at
`https://enbox-dwn.fly.dev`. To confirm the server is reachable:

```sh
curl -fsS https://enbox-dwn.fly.dev/info | jq .
```

## Application structure

- `src/App.tsx` — shell, routing, global error banner, recovery-phrase modal.
- `src/main.tsx` — React entrypoint.
- `src/enbox/EnboxProvider.tsx` — wires up `AuthManager` + `Enbox`,
  handles connect / restoreSession / disconnect, surfaces recovery
  phrase + errors to the UI.
- `src/enbox/protocols.ts` — installs built-in and demo protocols.
- `src/enbox/notes-tags-protocols.ts` — `demo-notes` (protocol A) +
  `demo-tags` (protocol B, uses+$ref into notes) for the cross-
  protocol scenario.
- `src/enbox/grants-protocol.ts` — `demo-grants` for the delegation
  scenario.
- `src/pages/notes-tags-page.tsx` — UI that walks through the
  cross-protocol composition + prune cascade.
- `src/pages/grants-page.tsx` — UI that walks through
  generate-delegate → issue-grant → delegate-write → revoke → blocked-
  write.
- `src/components/recovery-phrase-modal.tsx` — 12-word phrase
  disclosure modal.
- `src/components/error-banner.tsx` — persistent top-of-app error
  banner for connect/sync failures.
- `src/components/version-panel.tsx` — authoritative build info table.

## Build

```sh
bun run build
```

The output is a static PWA under `dist/`, suitable for any static
hosting provider.

## License

Apache-2.0 — see [LICENSE](./LICENSE).
