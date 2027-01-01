# Enbox Tasks Demo

A live multi-list Tasks web app built with `@enbox/browser` and `@enbox/react`. No application backend is required — every list and task is encrypted in your personal Decentralized Web Node (DWN) and synced locally in IndexedDB.

- **Live demo:** [https://demo-dapp.enbox.id](https://demo-dapp.enbox.id)
- **Quickstart guide:** [https://enbox.id/docs/quickstart](https://enbox.id/docs/quickstart)
- **Enbox docs:** [https://enbox.id](https://enbox.id)

> **Ephemeral dev storage:** By default, connecting uses the free Enbox Dev wallet (`https://dev-wallet.enbox.id`) backed by `https://dev.dwn.enbox.id`. No invite code is needed, and dev server data may be periodically wiped. Click **More** in the connect modal to point at any self-hosted or custom wallet.

## What it demonstrates

- **Wallet-owned identity & scoped grants** via `EnboxProvider` and `useEnboxConnection`
- **Typed encrypted DWN modules** (`src/features/tasks/module.ts`) with runtime record validation
- **Shared reactive stores** (`src/features/tasks/store.ts`) consumed with `useFeature` and `useStore`
- **Multi-list task management:** create/switch/delete lists and add, toggle, filter, rename, and delete tasks
- **Live sync status & public profile** (`src/components/SyncBadge.tsx`, `src/components/ProfileCard.tsx`)
- **Application-owned DWeb service worker** (`src/sw.ts`) bundled by Vite with no Workbox dependency

## Run locally

Requires [Bun](https://bun.sh) (see `.bun-version`) or Node.js 22.12+.

```sh
bun install
bun run dev
```

Open the local URL and click **Connect wallet**.

### Checks & production build

```sh
bun run lint
bun run typecheck
bun run test
bun run build
bun run preview
```

## Build your own app

Scaffold a fresh Enbox React starter in seconds:

```sh
bun create @enbox/dapp@latest my-app
# or
npm create @enbox/dapp@latest my-app
```

To target a self-hosted or custom wallet in your own deployment, pass `walletUrl` (to pin one wallet) or `wallets` (for a custom picker catalog) in `src/app/application.ts`. See the [custom wallet guide](https://enbox.id/docs/guides/custom-wallet).

## License

[Apache-2.0](./LICENSE)
