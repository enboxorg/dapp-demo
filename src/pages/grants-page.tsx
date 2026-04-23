import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Loader2Icon,
  KeyIcon,
  ShieldIcon,
  ShieldOffIcon,
  PlayIcon,
  UserPlusIcon,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Typography } from "@/components/ui/typography";
import { useEnbox } from "@/enbox";
import {
  DemoGrantsDefinition,
  DemoGrantsProtocol,
} from "@/enbox/grants-protocol";
import { toastError, toastSuccess } from "@/lib/utils";
import type { PermissionGrant } from "@enbox/api";
import { DwnApi } from "@enbox/api/advanced";
import { processConnectedGrants } from "@enbox/auth";
import { DwnInterface } from "@enbox/agent";
import type { EnboxUserAgent } from "@enbox/agent";
import { DwnInterfaceName, DwnMethodName, Time } from "@enbox/dwn-sdk-js";

/**
 * GRANTS + DELEGATED WRITES demo.
 *
 * This page exercises the full grant lifecycle end-to-end:
 *
 *   1. Generate a second identity in the connected agent (the "delegate").
 *   2. Issue a `PermissionsGrant` from the primary DID → delegate DID
 *      scoped to `DemoGrantsProtocol`, RecordsWrite, delegated=true.
 *   3. Import the grant on the delegate partition via
 *      `processConnectedGrants` so the delegate can find it when
 *      signing delegated writes.
 *   4. Delegate writes a `delegateNote` via an Enbox instance
 *      constructed with `delegateDid` set — the DwnApi auto-attaches
 *      the delegated grant to the `RecordsWrite` message.
 *   5. Revoke the grant from the primary side.
 *   6. Attempt another delegate write — the local DWN rejects it
 *      because the grant lookup filters out revoked grants; the UI
 *      surfaces the rejection via a visible error banner (not a
 *      silent drop).
 *
 * All buttons expose `data-testid` hooks so the agent-browser validator
 * can drive the sequence deterministically (VAL-DEMO-011/012).
 */

interface DelegateNoteRow {
  id: string;
  body: string;
  writtenAt: string;
  authoredBy: string;
}

export const GrantsPage: React.FC = () => {
  const { enbox, did, protocolsInitialized } = useEnbox();

  const [delegateDid, setDelegateDid] = useState<string | undefined>();
  const [grant, setGrant] = useState<PermissionGrant | undefined>();
  const [isRevoked, setIsRevoked] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [rows, setRows] = useState<DelegateNoteRow[]>([]);
  const [lastDelegateError, setLastDelegateError] = useState<string | undefined>();

  /**
   * DwnApi instance that signs writes as the delegate DID. Created lazily
   * once we have both a connected primary session AND a delegate DID.
   *
   * NOTE: We deliberately skip the `Enbox.connect(...).using(...)` path
   * here because `TypedEnbox._autoConfigureOnce()` calls
   * `protocols.query` / `protocols.configure` from the delegate's side,
   * which would require extra grants (ProtocolsQuery + ProtocolsConfigure)
   * just to run the delegated write. Using raw `DwnApi.records.write(...)`
   * lets us attach only the `Records.Write`-scoped `delegatedGrant` that
   * the demo cares about.
   */
  const delegateDwn = useMemo(() => {
    if (!enbox || !did || !delegateDid) {
      return undefined;
    }
    return new DwnApi({
      agent        : enbox.agent,
      connectedDid : did,
      delegateDid,
    });
  }, [enbox, did, delegateDid]);

  const reloadNotes = useCallback(async (): Promise<void> => {
    if (!enbox || !protocolsInitialized) { return; }
    try {
      const api = enbox.using(DemoGrantsProtocol);
      const { records } = await api.records.query('delegateNote');
      const loaded: DelegateNoteRow[] = [];
      if (records) {
        for (const r of records) {
          const data = await r.data.json() as { body: string; writtenAt: string };
          loaded.push({
            id         : r.id,
            body       : data.body,
            writtenAt  : data.writtenAt,
            authoredBy : r.author,
          });
        }
      }
      setRows(loaded);
    } catch (error) {
      toastError('Load delegate notes failed', error);
    }
  }, [enbox, protocolsInitialized]);

  useEffect(() => {
    if (protocolsInitialized) {
      void reloadNotes();
    }
  }, [protocolsInitialized, reloadNotes]);

  const generateDelegate = async (): Promise<void> => {
    if (!enbox) { return; }
    setIsBusy(true);
    try {
      const userAgent = enbox.agent as EnboxUserAgent;
      const delegateIdentity = await userAgent.identity.create({
        didMethod : 'jwk',
        metadata  : { name: `demo-grants delegate ${Date.now()}` },
      });

      // Install the demo-grants protocol on the delegate's LOCAL tenant
      // so the delegate's agent can locally validate record writes and
      // short-circuit TypedEnbox auto-configure. The record writes
      // themselves still carry the `delegatedGrant` which is what the
      // owner's remote DWN checks against.
      await userAgent.processDwnRequest({
        author        : delegateIdentity.did.uri,
        target        : delegateIdentity.did.uri,
        messageType   : DwnInterface.ProtocolsConfigure,
        messageParams : { definition: DemoGrantsDefinition },
      });

      setDelegateDid(delegateIdentity.did.uri);
      toastSuccess(
        'Delegate identity created',
        delegateIdentity.did.uri,
      );
    } catch (error) {
      toastError('Could not create delegate identity', error);
    } finally {
      setIsBusy(false);
    }
  };

  const issueGrant = async (): Promise<void> => {
    if (!enbox || !did || !delegateDid) { return; }
    setIsBusy(true);
    setLastDelegateError(undefined);

    try {
      // We need direct access to DwnApi.permissions — not exposed on
      // the public `Enbox` surface; `@enbox/api/advanced` provides it.
      const grantorDwn = new DwnApi({ agent: enbox.agent, connectedDid: did });

      const expires = Time.createOffsetTimestamp({ seconds: 60 * 60 }); // 1 hour
      const newGrant = await grantorDwn.permissions.grant({
        store       : true,
        grantedTo   : delegateDid,
        dateExpires : expires,
        delegated   : true,
        description : `dapp-demo: delegated write in ${DemoGrantsDefinition.protocol}`,
        scope       : {
          interface : DwnInterfaceName.Records,
          method    : DwnMethodName.Write,
          protocol  : DemoGrantsDefinition.protocol,
        },
      });

      // Persist the grant on the delegate's tenant so the delegate agent
      // can find it when composing delegated writes. The dedicated
      // helper handles the two-phase write (delegate partition + signed-
      // as-owner copy on the connected partition).
      await processConnectedGrants({
        agent        : enbox.agent as EnboxUserAgent,
        connectedDid : did,
        delegateDid  : delegateDid,
        grants       : [newGrant.rawMessage],
      });

      setGrant(newGrant);
      setIsRevoked(false);
      toastSuccess('Grant issued', newGrant.id);
    } catch (error) {
      toastError('Grant issuance failed', error);
    } finally {
      setIsBusy(false);
    }
  };

  const delegateWrite = async (): Promise<void> => {
    if (!delegateDwn) {
      setLastDelegateError('No delegate identity / grant yet.');
      return;
    }
    setIsBusy(true);
    setLastDelegateError(undefined);
    try {
      const now = new Date().toISOString();
      const body = `Delegate write @ ${now}`;
      const schema = DemoGrantsDefinition.types.delegateNote.schema as string;

      const { status, record } = await delegateDwn.records.write({
        data         : { body, writtenAt: now },
        store        : true,
        protocol     : DemoGrantsDefinition.protocol,
        protocolPath : 'delegateNote',
        schema,
        dataFormat   : 'application/json',
      });
      if (status.code === 202 && record) {
        // Push to the owner's hosted DWN so the grantor's reload reflects
        // the new record.
        await record.send();
        toastSuccess('Delegate write succeeded', record.id);
      } else {
        const msg = `Delegate write rejected: ${status.code} ${status.detail}`;
        setLastDelegateError(msg);
        toastError('Delegate write rejected', new Error(msg));
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      setLastDelegateError(msg);
      toastError('Delegate write rejected', error);
    } finally {
      setIsBusy(false);
      await reloadNotes();
    }
  };

  const revokeGrant = async (): Promise<void> => {
    if (!grant) { return; }
    setIsBusy(true);
    try {
      await grant.revoke();
      // confirm revocation round-trip
      const revoked = await grant.isRevoked();
      setIsRevoked(revoked);
      toastSuccess('Grant revoked', grant.id);
    } catch (error) {
      toastError('Revoke failed', error);
    } finally {
      setIsBusy(false);
    }
  };

  if (!enbox) {
    return <>Enbox not connected.</>;
  }
  if (!protocolsInitialized) {
    return (
      <div className="flex items-center gap-2">
        <Loader2Icon className="h-4 w-4 animate-spin" />
        <Typography variant="p">Installing protocols…</Typography>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-2xl" data-testid="grants-page">
      <Typography variant="h1">Grants + delegated writes</Typography>
      <Typography variant="muted">
        Generate a delegate identity, issue a grant, exercise the delegated
        write, revoke, and confirm subsequent writes are blocked.
      </Typography>

      {/* Step 1 — generate delegate */}
      <section className="border rounded p-4 space-y-2">
        <Typography variant="h3">Step 1. Delegate identity</Typography>
        {delegateDid ? (
          <div
            className="font-mono text-xs break-all"
            data-testid="delegate-did"
          >
            {delegateDid}
          </div>
        ) : (
          <Typography variant="p">No delegate identity yet.</Typography>
        )}
        <Button
          onClick={generateDelegate}
          disabled={isBusy || !!delegateDid}
          data-testid="grants-generate-delegate"
        >
          <UserPlusIcon className="mr-2 h-4 w-4" /> Generate delegate DID
        </Button>
      </section>

      {/* Step 2 — issue grant */}
      <section className="border rounded p-4 space-y-2">
        <Typography variant="h3">Step 2. Issue grant</Typography>
        {grant ? (
          <div className="text-sm font-mono break-all" data-testid="grant-details">
            <div><strong>id:</strong> {grant.id}</div>
            <div><strong>grantor:</strong> {grant.grantor}</div>
            <div><strong>grantee:</strong> {grant.grantee}</div>
            <div>
              <strong>scope:</strong>{' '}
              Records.Write on {(grant.scope as { protocol?: string }).protocol ?? '—'}
            </div>
            <div>
              <strong>revoked:</strong>{' '}
              <span data-testid="grant-revoked-flag">{String(isRevoked)}</span>
            </div>
          </div>
        ) : (
          <Typography variant="p">No grant yet.</Typography>
        )}
        <Button
          onClick={issueGrant}
          disabled={isBusy || !delegateDid}
          data-testid="grants-issue-grant"
        >
          <KeyIcon className="mr-2 h-4 w-4" /> Issue grant
        </Button>
      </section>

      {/* Step 3 — delegate write */}
      <section className="border rounded p-4 space-y-2">
        <Typography variant="h3">Step 3. Delegate write</Typography>
        <Button
          onClick={delegateWrite}
          disabled={isBusy || !grant}
          data-testid="grants-delegate-write"
        >
          <PlayIcon className="mr-2 h-4 w-4" /> Delegate write note
        </Button>
        {lastDelegateError && (
          <div
            role="alert"
            className="text-sm text-destructive rounded border border-destructive p-2"
            data-testid="grants-delegate-error"
          >
            {lastDelegateError}
          </div>
        )}

        <Typography variant="muted">Grantor view of delegate-written notes:</Typography>
        <ul className="space-y-1 text-sm font-mono" data-testid="grants-notes-list">
          {rows.map((r) => (
            <li
              key={r.id}
              className="rounded border p-2"
              data-testid={`grant-note-${r.id}`}
            >
              <div><strong>id:</strong> {r.id}</div>
              <div><strong>author:</strong> {r.authoredBy}</div>
              <div><strong>body:</strong> {r.body}</div>
              <div><strong>writtenAt:</strong> {r.writtenAt}</div>
            </li>
          ))}
          {rows.length === 0 && (
            <li className="text-muted-foreground" data-testid="grants-notes-empty">
              (no delegate-written notes yet)
            </li>
          )}
        </ul>
      </section>

      {/* Step 4 — revoke */}
      <section className="border rounded p-4 space-y-2">
        <Typography variant="h3">Step 4. Revoke grant</Typography>
        <div className="flex gap-2">
          <Button
            onClick={revokeGrant}
            disabled={isBusy || !grant || isRevoked}
            data-testid="grants-revoke"
            variant="destructive"
          >
            {isRevoked ? (
              <><ShieldOffIcon className="mr-2 h-4 w-4" /> Revoked</>
            ) : (
              <><ShieldIcon className="mr-2 h-4 w-4" /> Revoke grant</>
            )}
          </Button>
          <Button
            onClick={reloadNotes}
            variant="outline"
            disabled={isBusy}
            data-testid="grants-reload"
          >
            Reload
          </Button>
        </div>
      </section>
    </div>
  );
};
