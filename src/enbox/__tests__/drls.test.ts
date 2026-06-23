import { describe, expect, it } from "vitest";
import { ProfileDefinition } from "@enbox/protocols";

import { drlReadProtocolUrl } from "../drls";

describe("DRL helpers", () => {
  it("builds protocol read URLs with optional DWN filter params", () => {
    expect(drlReadProtocolUrl(
      "did:example:alice",
      ProfileDefinition.protocol,
      "profile/avatar",
      { filter: { contextId: "profile-context", empty: undefined } },
    )).toBe(
      "https://dweb/did:example:alice/read/protocols/"
      + "aHR0cHM6Ly9pZGVudGl0eS5mb3VuZGF0aW9uL3Byb3RvY29scy9wcm9maWxl"
      + "/profile/avatar?filter.contextId=profile-context",
    );
  });
});
