import { Either, Schema } from "effect";
import { describe, expect, it } from "vitest";

import { DidSchema, did } from "../ids";

describe("branded identifiers", () => {
  it("brands valid DIDs at Effect boundaries", () => {
    expect(did("did:example:alice")).toBe("did:example:alice");
  });

  it("rejects invalid DID input", () => {
    const decoded = Schema.decodeUnknownEither(DidSchema)("alice");

    expect(Either.isLeft(decoded)).toBe(true);
  });
});
