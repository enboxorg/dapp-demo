/**
 * Demo protocol for the GRANTS + DELEGATED WRITES scenario.
 *
 * A minimal "scoped writes" protocol that:
 *
 *   1. lets the authenticated identity issue a `PermissionsGrant` authorizing
 *      a second DID to write `delegateNote` records in this protocol;
 *   2. lets the delegate (impersonating the grantor via the grant) write
 *      records under the grantor's tenant;
 *   3. after the grantor revokes the grant, subsequent delegate writes
 *      are rejected by the DWN (visible UI error, no cascade to the
 *      grantor's view).
 *
 * The grant/revoke flow is driven directly by the `@enbox/api`
 * `enbox.dwn.permissions` sub-API on the grantor side, and by manually
 * crafting signed DWN messages authored by the delegate DID on the
 * delegate side.
 *
 * @module
 */

import type { ProtocolDefinition } from '@enbox/dwn-sdk-js';

import { defineProtocol } from '@enbox/api';

/** Data shape for a delegate-written note (grants demo). */
export type DelegateNoteData = {
  /** Short note body written by the delegate. */
  body: string;
  /** Timestamp the delegate created the note. */
  writtenAt: string;
};

export const DemoGrantsDefinition = {
  protocol  : 'https://dapp-demo.enbox.id/protocols/demo-grants',
  published : false,
  types     : {
    delegateNote: {
      schema      : 'https://dapp-demo.enbox.id/schemas/demo-grants/delegate-note',
      dataFormats : ['application/json'],
    },
  },
  structure: {
    // The tenant can always write (DWN default). Grants extend this write
    // capability to any authorized delegate via `delegatedGrant` message
    // properties. Anyone can read so the grantor can surface delegate-
    // written records to external viewers.
    delegateNote: {
      $actions: [
        { who: 'anyone', can: ['read'] },
      ],
    },
  },
} as const satisfies ProtocolDefinition;

/** Typed grants-demo protocol. */
export const DemoGrantsProtocol = defineProtocol(
  DemoGrantsDefinition,
  {} as { delegateNote: DelegateNoteData },
);
