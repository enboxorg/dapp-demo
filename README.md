# Enbox Focus Boards

An Enbox DApp example that demonstrates a realistic decentralized app surface:

- full Enbox connection with a local DID or the unified browser wallet popup flow
- read-only Profile protocol access with live profile display
- read-only Social Graph protocol access for friends and groups
- a custom Focus Boards protocol for task boards, one-level subtasks, shares, and imported shared boards

## Running Locally

Requirements:

- node v20.x (`nvm use 20`)
- pnpm v9 (`npm i -g pnpm`)
- docker, if you want the local DWN server from `docker-compose.yml`

```sh
pnpm i
docker compose up -d
pnpm dev
```

Build the production PWA with:

```sh
pnpm build
```

## App Structure

- `src/enbox/EnboxProvider.tsx` owns the Enbox auth/session lifecycle.
- `src/components/connect/connect-selector.tsx` chooses local identity creation or the SDK-managed wallet popup; `src/enbox/config.ts` defines the requested scopes.
- `src/enbox/focus-board-protocol.ts` defines the custom board/task/share/import protocol.
- `src/lib/focus-board-repository.ts` wraps typed Enbox protocol operations.
- `src/components/focus-board/` contains the connected DApp experience.
- `src/components/profile-settings.tsx` remains a DRL/profile editing example for local testing.

## Focus Boards Protocol

The custom protocol is `https://enbox.org/protocols/focus-board`.

Records:

- `board`: a top-level task board.
- `board/task`: a task record. Subtasks are one level deep by setting the `parentTaskId` tag and data field.
- `board/share`: a role record scoped to a board and recipient DID. The UI can create this from a Social Graph friend or a manually entered DID.
- `importedBoard`: a local record that persists an applied shared board, so the user can navigate back to another DID's board quickly.

Shared boards are viewed read-only. The owner keeps write access to their own boards, while imported boards query the owner's DWN with the `board/share` protocol role.

## Verification

Current checks:

```sh
pnpm lint
pnpm build
```
