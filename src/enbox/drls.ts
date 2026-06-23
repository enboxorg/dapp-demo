import { Convert } from '@enbox/common';
import { Effect } from "effect";

import { sdkError } from "./effect/errors";
import { runEnboxPromise } from "./effect/runtime";

export const drlFetchRecordEffect = (did: string, recordId: string) => {
  const dwebUrl = `https://dweb/${did}/records/${recordId}`;
  return Effect.tryPromise({
    try: () => fetch(dwebUrl),
    catch: sdkError("drl.fetchRecord"),
  });
};

export const drlFetchRecord = (did: string, recordId: string) => {
  return runEnboxPromise(drlFetchRecordEffect(did, recordId));
};

export const drlFetchRecordJson = async (did: string, recordId: string) => {
  const res = await drlFetchRecord(did, recordId);
  return runEnboxPromise(handleJsonResponseEffect(res));
};

export const drlReadProtocolUrl = (
  did: string,
  protocolIdUri: string,
  subpath: string,
  options?: { filter?: Record<string, string | undefined> },
) => {
  const encodedProtocolIdUri = Convert.string(protocolIdUri).toBase64Url();
  const params = new URLSearchParams();

  for (const [key, value] of Object.entries(options?.filter ?? {})) {
    if (value) {
      params.set(`filter.${key}`, value);
    }
  }

  const query = params.toString();
  return `https://dweb/${did}/read/protocols/${encodedProtocolIdUri}/${subpath}${query ? `?${query}` : ""}`;
};

export const drlReadProtocolEffect = (
  did: string,
  protocolIdUri: string,
  subpath: string
) => {
  const dwebUrl = drlReadProtocolUrl(did, protocolIdUri, subpath);
  return Effect.tryPromise({
    try: () => fetch(dwebUrl),
    catch: sdkError("drl.readProtocol"),
  });
};

export const drlReadProtocol = (
  did: string,
  protocolIdUri: string,
  subpath: string
) => {
  return runEnboxPromise(drlReadProtocolEffect(did, protocolIdUri, subpath));
};

export const drlReadProtocolJson = async (
  did: string,
  protocolIdUri: string,
  subpath: string
) => {
  const res = await drlReadProtocol(did, protocolIdUri, subpath);
  return runEnboxPromise(handleJsonResponseEffect(res));
};

const handleJsonResponseEffect = (res: Response) =>
  Effect.gen(function* () {
    if (res.ok) {
      return yield* Effect.tryPromise({
        try: () => res.json(),
        catch: sdkError("drl.response.json"),
      });
    }

    const errorText = yield* Effect.tryPromise({
      try: () => res.text(),
      catch: sdkError("drl.response.text"),
    }).pipe(Effect.catchAll((error) => Effect.succeed(String(error))));

    return yield* Effect.fail(new Error(`${res.status} ${errorText}`));
  }
);
