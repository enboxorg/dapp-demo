import { ConnectDefinition, ListsDefinition, ProfileDefinition, SocialGraphDefinition } from '@enbox/protocols';
import { DwnApi } from "@enbox/api/advanced";

/**
 * Canonicalizes an object per RFC 8785 (JSON Canonicalization Scheme).
 * Sorts keys alphabetically and stringifies.
 */
function canonicalize(obj: { [key: string]: unknown }): string {
  const sortObjKeys = (obj: unknown): unknown => {
    if (obj !== null && typeof obj === 'object' && !Array.isArray(obj)) {
      const sortedKeys = Object.keys(obj as Record<string, unknown>).sort();
      const sortedObj: Record<string, unknown> = {};
      for (const key of sortedKeys) {
        sortedObj[key] = sortObjKeys((obj as Record<string, unknown>)[key]);
      }
      return sortedObj;
    }
    return obj;
  };

  return JSON.stringify(sortObjKeys(obj));
}

// SocialGraphDefinition must be installed first because ProfileDefinition and
// ListsDefinition both declare `uses: { social: '…/social-graph' }`.
const dependencyProtocols = [SocialGraphDefinition, ConnectDefinition];
const dependentProtocols  = [ProfileDefinition, ListsDefinition];

async function installProtocol(
  dwn: DwnApi,
  did: string,
  definition: Parameters<DwnApi['protocols']['configure']>[0]['definition'],
  installed: Awaited<ReturnType<DwnApi['protocols']['query']>>,
): Promise<void> {
  const record = installed.protocols.find(
    (record) => definition.protocol === record.definition.protocol
  );

  if (!record) {
    console.info("installing protocol: " + definition.protocol);
    const { protocol } = await dwn.protocols.configure({ definition });
    try { await protocol?.send(did); } catch (e) {
      console.log("remote push of configuration failed for " + definition.protocol, e);
    }
  } else if (canonicalize(record.definition) !== canonicalize(definition)) {
    console.info("updating protocol: " + definition.protocol);
    const { protocol } = await dwn.protocols.configure({ definition });
    try { await protocol?.send(did); } catch (e) {
      console.log("remote push of configuration failed for " + definition.protocol, e);
    }
  } else {
    console.info("protocol already installed: " + definition.protocol);
  }
}

export const installProtocols = async (dwn: DwnApi, did: string) => {
  const installed = await dwn.protocols.query({});
  try {
    // Install dependency protocols first (no `uses` composition dependencies).
    for (const definition of dependencyProtocols) {
      await installProtocol(dwn, did, definition, installed);
    }

    // Now install protocols that compose with the ones above via `uses`.
    for (const definition of dependentProtocols) {
      await installProtocol(dwn, did, definition, installed);
    }
  } catch (e) {
    console.log("local install of configuration failed", e);
    return false;
  }
  return true;
};
