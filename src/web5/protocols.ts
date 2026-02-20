import { ProfileDefinition, ConnectDefinition, ListsDefinition } from '@enbox/protocols';
import { DwnApi } from "@enbox/api";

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

const protocols = [ProfileDefinition, ConnectDefinition, ListsDefinition];

export const installProtocols = async (dwn: DwnApi, did: string) => {
  const installed = await dwn.protocols.query({ message: {} });
  const configurationPromises = [];
  try {
    for (const definition of protocols) {
      const record = installed.protocols.find(
        (record) => definition.protocol === record.definition.protocol
      );

      if (!record) {
        console.info("installing protocol: " + definition.protocol);
        configurationPromises.push(
          dwn.protocols.configure({
            message: { definition },
          })
        );
      } else if (canonicalize(record.definition) !== canonicalize(definition)) {
        console.info("updating protocol: " + definition.protocol);
        configurationPromises.push(dwn.protocols.configure({
          message: { definition }
        }));
      } else {
        console.info("protocol already installed: " + definition.protocol);
      }
    }

    const configurationResponses = await Promise.all(configurationPromises);
    try {
      await Promise.all(
        configurationResponses.map(({ protocol }) => protocol?.send(did))
      );
    } catch (e) {
      console.log("remote push of configuration failed", e);
      return true;
    }
  } catch (e) {
    console.log("local install of configuration failed", e);
    return false;
  }
  return true;
};
