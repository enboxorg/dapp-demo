/**
 * Demo protocols for the NOTES + TAGS cross-protocol composition scenario.
 *
 * Two protocols linked via `uses` + `$ref`:
 *
 * - {@link DemoNotesProtocol}  — a standalone "notes" protocol (protocol A).
 * - {@link DemoTagsProtocol}   — a tags protocol (protocol B) that composes
 *                               with notes via `$ref: 'notes:note'`. Tag
 *                               records are written under the note's
 *                               context via `parentContextId`.
 *
 * When the tester deletes a note with `prune: true`, the child tag records
 * (which live in a separate protocol) MUST survive. This exercises the
 * `#298` cross-protocol prune-cascade fix shipped in `@enbox/dwn-sdk-js`:
 * `purgeRecordDescendants` is now scoped by `protocol` so a prune in one
 * protocol cannot destroy records governed by another.
 *
 * See: https://github.com/enboxorg/enbox/issues/298
 *
 * @module
 */

import type { ProtocolDefinition } from '@enbox/dwn-sdk-js';

import { defineProtocol } from '@enbox/api';

// ---------------------------------------------------------------------------
// Data types
// ---------------------------------------------------------------------------

/** Data shape for a demo note. */
export type NoteData = {
  title: string;
  body: string;
};

/** Data shape for a demo tag attached to a note. */
export type TagData = {
  /** A short tag label (e.g., "urgent", "work"). */
  label: string;
  /** Record ID of the note this tag references (kept for easy display). */
  noteId: string;
};

// ---------------------------------------------------------------------------
// Protocol A — notes
// ---------------------------------------------------------------------------

export const DemoNotesDefinition = {
  protocol  : 'https://dapp-demo.enbox.id/protocols/demo-notes',
  published : false,
  types     : {
    note: {
      schema      : 'https://dapp-demo.enbox.id/schemas/demo-notes/note',
      dataFormats : ['application/json'],
    },
  },
  structure: {
    note: {
      $actions: [
        { who: 'anyone', can: ['create', 'read', 'update', 'delete', 'prune'] },
      ],
    },
  },
} as const satisfies ProtocolDefinition;

/** Typed notes protocol (protocol A). */
export const DemoNotesProtocol = defineProtocol(
  DemoNotesDefinition,
  {} as { note: NoteData },
);

// ---------------------------------------------------------------------------
// Protocol B — tags (composes with notes via $ref)
// ---------------------------------------------------------------------------

export const DemoTagsDefinition = {
  protocol  : 'https://dapp-demo.enbox.id/protocols/demo-tags',
  published : false,
  uses      : {
    notes: 'https://dapp-demo.enbox.id/protocols/demo-notes',
  },
  types: {
    tag: {
      schema      : 'https://dapp-demo.enbox.id/schemas/demo-tags/tag',
      dataFormats : ['application/json'],
    },
  },
  structure: {
    note: {
      $ref: 'notes:note',
      tag : {
        $actions: [
          { who: 'anyone', can: ['create', 'read', 'update', 'delete'] },
        ],
      },
    },
  },
} as const satisfies ProtocolDefinition;

/** Typed tags protocol (protocol B). */
export const DemoTagsProtocol = defineProtocol(
  DemoTagsDefinition,
  {} as { tag: TagData },
);
